import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { PaginationResponse } from '../../../common/dto/pagination-response.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { assertDocumentStatus, DocumentStatus, todayIst } from '../../../common/utils/document-status.util';
import { D, money, qty, rate4 } from '../../../common/utils/money.util';
import { PostingContextService } from '../stock-register/posting-context.service';
import { StockPostingService } from '../stock-register/stock-posting.service';
import { StockWarning } from '../stock-register/stock-register.interface';
import { CreateOpeningStockDto, OpeningStockLineDto, OpeningStockQueryDto, UpdateOpeningStockDto } from './opening-stock.dto';
import { IOpeningStock } from './opening-stock.interface';
import { OpeningStockModel } from './opening-stock.model';

/**
 * Opening stock (SRD §3.3 / client OpeningStock): lots brought into the books, dated at the financial
 * year's books-begin date. Saved as drafts, then posted into the stock register; cancel = reversal.
 */
@Injectable()
export class OpeningStockService {
  constructor(
    @InjectModel(OpeningStockModel) private readonly model: typeof OpeningStockModel,
    private readonly context: PostingContextService,
    private readonly posting: StockPostingService,
    private readonly sequelize: Sequelize,
  ) {}

  async list(businessId: string, query: OpeningStockQueryDto) {
    const where: WhereOptions<IOpeningStock> = { business_id: businessId };

    for (const key of ['location_master_id', 'financial_year_id', 'item_master_id', 'status'] as const) {
      if (query[key]) Object.assign(where, { [key]: query[key] });
    }

    const { rows, count } = await this.model.findAndCountAll({
      where,
      order: [['opening_stock_code', 'ASC']],
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    });

    return PaginationResponse.of(rows, count, query.page, query.pageSize);
  }

  async get(businessId: string, id: string, transaction?: Transaction, lock = false): Promise<OpeningStockModel> {
    const row = await this.model.findOne({ where: { business_id: businessId, id }, transaction, lock: lock ? transaction?.LOCK.UPDATE : undefined });

    if (!row) throw new NotFoundException({ message: 'Opening stock entry not found', details: { code: 'OPENING_STOCK_NOT_FOUND' } });

    return row;
  }

  async create(auth: BusinessAuthUser, dto: CreateOpeningStockDto) {
    return this.sequelize.transaction(async (transaction) => {
      const location = await this.context.location(auth.businessId, dto.location_master_id, transaction);
      const year = dto.financial_year_id
        ? await this.context.yearById(auth.businessId, location.legal_entity_master_id, dto.financial_year_id, transaction)
        : await this.context.yearFor(auth.businessId, location.legal_entity_master_id, todayIst(), transaction);

      const rows: OpeningStockModel[] = [];

      for (const line of dto.lines) {
        this.assertLine(line);
        rows.push(
          await this.model.create(
            {
              business_id: auth.businessId,
              opening_stock_code: await nextBusinessCode(this.sequelize, transaction, 'inventorymgmt.opening_stock', 'opening_stock_code', auth.businessId),
              financial_year_id: year.id,
              financial_year: year.fy_label,
              location_master_id: location.id,
              ...this.lineValues(line),
              created_by: auth.actorId,
            },
            { transaction },
          ),
        );
      }

      const warnings: StockWarning[] = [];

      if (dto.post) {
        for (const [i, row] of rows.entries()) warnings.push(...(await this.postRow(auth, row, transaction, dto.lines[i].serial_numbers)));
      }

      return { entries: rows, warnings };
    });
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateOpeningStockDto) {
    return this.sequelize.transaction(async (transaction) => {
      const row = await this.get(auth.businessId, id, transaction, true);

      assertDocumentStatus(row, [DocumentStatus.Draft], 'edit');

      const merged = { ...row.toJSON(), ...dto } as OpeningStockLineDto;

      this.assertLine(merged);

      return row.update({ ...this.lineValues(merged), updated_by: auth.actorId }, { transaction });
    });
  }

  async post(auth: BusinessAuthUser, ids: string[]) {
    return this.sequelize.transaction(async (transaction) => {
      const warnings: StockWarning[] = [];
      const entries: OpeningStockModel[] = [];

      for (const id of ids) {
        const row = await this.get(auth.businessId, id, transaction, true);

        warnings.push(...(await this.postRow(auth, row, transaction)));
        entries.push(row);
      }

      return { entries, warnings };
    });
  }

  async cancel(auth: BusinessAuthUser, id: string, dto: CancelDocumentDto) {
    return this.sequelize.transaction(async (transaction) => {
      const row = await this.get(auth.businessId, id, transaction, true);

      assertDocumentStatus(row, [DocumentStatus.Draft, DocumentStatus.Posted], 'cancel');

      let warnings: StockWarning[] = [];

      if (row.status === DocumentStatus.Posted) {
        const year = await this.yearOf(auth.businessId, row, transaction);

        ({ warnings } = await this.posting.reverseDocument(
          { businessId: auth.businessId, actorId: auth.actorId, movementDate: year.books_begin_date, sourceDocType: 'opening_stock', sourceDocId: row.id },
          transaction,
        ));
      }

      await row.update(
        { status: DocumentStatus.Cancelled, cancelled_at: new Date(), cancelled_by: auth.actorId, cancel_reason: dto.cancel_reason, updated_by: auth.actorId },
        { transaction },
      );

      return { entry: row, warnings };
    });
  }

  private async postRow(auth: BusinessAuthUser, row: OpeningStockModel, transaction: Transaction, serials: string[] = []): Promise<StockWarning[]> {
    assertDocumentStatus(row, [DocumentStatus.Draft], 'post');

    const year = await this.yearOf(auth.businessId, row, transaction);
    const { movements, warnings } = await this.posting.post(
      { businessId: auth.businessId, actorId: auth.actorId, movementDate: year.books_begin_date, sourceDocType: 'opening_stock', sourceDocId: row.id },
      [
        {
          location_master_id: row.location_master_id,
          item_master_id: row.item_master_id,
          qty: row.item_qty,
          movement_type: 'opening',
          source_line_id: row.id,
          serial_numbers: serials,
          lot: {
            item_child_purchase_rate: row.item_pur_rate,
            item_child_mrp: row.item_mrp,
            item_child_sales_rate: row.item_sale_rate,
            batch_no: row.batch_no,
            expiry_date: row.expiry_date,
          },
        },
      ],
      transaction,
    );

    await row.update(
      {
        item_child_barcode_id: movements[0]?.item_child_barcode_id ?? null,
        child_barcode: movements[0]?.item_child_barcode ?? null,
        status: DocumentStatus.Posted,
        posted_at: new Date(),
        posted_by: auth.actorId,
        updated_by: auth.actorId,
      },
      { transaction },
    );

    return warnings;
  }

  private async yearOf(businessId: string, row: OpeningStockModel, transaction: Transaction) {
    const location = await this.context.location(businessId, row.location_master_id, transaction);

    return this.context.yearById(businessId, location.legal_entity_master_id, row.financial_year_id, transaction);
  }

  private assertLine(line: OpeningStockLineDto) {
    if (D(line.item_qty).lte(0)) {
      throw new BadRequestException({ message: 'Quantity must be greater than zero', details: { code: 'INVALID_QTY', item_master_id: line.item_master_id } });
    }
    if (D(line.item_pur_rate).isNegative()) {
      throw new BadRequestException({ message: 'Purchase rate cannot be negative', details: { code: 'INVALID_RATE', item_master_id: line.item_master_id } });
    }
  }

  private lineValues(line: OpeningStockLineDto) {
    return {
      item_master_id: line.item_master_id,
      item_qty: qty(line.item_qty),
      item_pur_rate: rate4(line.item_pur_rate),
      item_mrp: line.item_mrp ? money(line.item_mrp) : null,
      item_sale_rate: line.item_sale_rate ? money(line.item_sale_rate) : null,
      batch_no: line.batch_no || null,
      expiry_date: line.expiry_date || null,
    };
  }
}
