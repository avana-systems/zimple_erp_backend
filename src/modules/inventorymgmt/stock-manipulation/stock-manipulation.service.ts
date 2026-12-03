import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { randomUUID } from 'crypto';
import { QueryTypes, Transaction, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { PaginationResponse } from '../../../common/dto/pagination-response.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { assertDocumentStatus, DocumentStatus, todayIst } from '../../../common/utils/document-status.util';
import { D, qty } from '../../../common/utils/money.util';
import { PostingContextService } from '../stock-register/posting-context.service';
import { StockPostingService } from '../stock-register/stock-posting.service';
import { CreateStockManipulationDto, StockManipulationQueryDto } from './stock-manipulation.dto';
import { IStockManipulation } from './stock-manipulation.interface';
import { StockManipulationModel } from './stock-manipulation.model';

/** Stock adjustments (SRD §3.3 E, client StockManipulation): posted on save, cancelled by reversal. */
@Injectable()
export class StockManipulationService {
  constructor(
    @InjectModel(StockManipulationModel) private readonly model: typeof StockManipulationModel,
    private readonly context: PostingContextService,
    private readonly posting: StockPostingService,
    private readonly sequelize: Sequelize,
  ) {}

  async list(businessId: string, query: StockManipulationQueryDto) {
    const where: WhereOptions<IStockManipulation> = { business_id: businessId };

    for (const key of ['location_master_id', 'stock_manipulation_type_id', 'item_master_id', 'status'] as const) {
      if (query[key]) Object.assign(where, { [key]: query[key] });
    }

    const { rows, count } = await this.model.findAndCountAll({
      where,
      order: [['stock_manipulation_code', 'DESC']],
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    });

    return PaginationResponse.of(rows, count, query.page, query.pageSize);
  }

  async get(businessId: string, id: string, transaction?: Transaction): Promise<StockManipulationModel> {
    const row = await this.model.findOne({ where: { business_id: businessId, id }, transaction, lock: transaction?.LOCK.UPDATE });

    if (!row) throw new NotFoundException({ message: 'Stock adjustment not found', details: { code: 'STOCK_MANIPULATION_NOT_FOUND' } });

    return row;
  }

  create(auth: BusinessAuthUser, dto: CreateStockManipulationDto) {
    return this.sequelize.transaction(async (transaction) => {
      if (D(dto.item_qty).lte(0)) throw new BadRequestException({ message: 'Quantity must be greater than zero', details: { code: 'INVALID_QTY' } });

      const type = await this.type(auth.businessId, dto.stock_manipulation_type_id, transaction);
      const location = await this.context.location(auth.businessId, dto.location_master_id, transaction);
      const date = dto.stock_manipulation_date ?? todayIst();

      await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date, transaction);

      const inward = type.stock_manipulation_operator === '+';

      if (!inward && !dto.item_child_barcode_id) {
        throw new BadRequestException({ message: 'item_child_barcode_id is required to issue stock', details: { code: 'LOT_REQUIRED' } });
      }
      if (!dto.item_child_barcode_id && dto.item_pur_rate === undefined) {
        throw new BadRequestException({ message: 'item_pur_rate is required for a new lot', details: { code: 'LOT_REQUIRED' } });
      }

      const id = randomUUID();
      const { movements, warnings } = await this.posting.post(
        { businessId: auth.businessId, actorId: auth.actorId, movementDate: date, sourceDocType: 'stock_manipulation', sourceDocId: id },
        [
          {
            location_master_id: location.id,
            item_master_id: dto.item_master_id,
            item_child_barcode_id: dto.item_child_barcode_id ?? null,
            lot: dto.item_child_barcode_id
              ? undefined
              : {
                  item_child_purchase_rate: dto.item_pur_rate!,
                  item_child_mrp: dto.item_mrp,
                  item_child_sales_rate: dto.item_sale_rate,
                  batch_no: dto.batch_no,
                  expiry_date: dto.expiry_date,
                },
            qty: inward ? dto.item_qty : D(dto.item_qty).neg().toString(),
            movement_type: inward ? 'adjustment_in' : 'adjustment_out',
            source_line_id: id,
          },
        ],
        transaction,
      );

      const moved = movements[0];

      if (!moved?.item_child_barcode_id) {
        throw new BadRequestException({ message: 'Item is not stock tracked', details: { code: 'ITEM_NOT_STOCK_TRACKED' } });
      }

      const [lot] = await this.sequelize.query<{ item_child_purchase_rate: string; item_child_mrp: string | null; item_child_sales_rate: string | null }>(
        'SELECT item_child_purchase_rate, item_child_mrp, item_child_sales_rate FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND id = $2',
        { bind: [auth.businessId, moved.item_child_barcode_id], type: QueryTypes.SELECT, transaction },
      );

      const row = await this.model.create(
        {
          business_id: auth.businessId,
          id,
          stock_manipulation_code: await nextBusinessCode(this.sequelize, transaction, 'inventorymgmt.stock_manipulation', 'stock_manipulation_code', auth.businessId),
          location_master_id: location.id,
          stock_manipulation_type_id: type.id,
          item_master_id: dto.item_master_id,
          item_child_barcode_id: moved.item_child_barcode_id,
          child_barcode: moved.item_child_barcode!,
          item_qty: qty(dto.item_qty),
          item_pur_rate: lot.item_child_purchase_rate,
          item_mrp: lot.item_child_mrp,
          item_sale_rate: lot.item_child_sales_rate,
          stock_manipulation_comments: dto.stock_manipulation_comments ?? null,
          stock_manipulation_date: date,
          status: DocumentStatus.Posted,
          posted_at: new Date(),
          posted_by: auth.actorId,
          created_by: auth.actorId,
        },
        { transaction },
      );

      return { adjustment: row, balance_qty: moved.balance_qty, warnings };
    });
  }

  cancel(auth: BusinessAuthUser, id: string, dto: CancelDocumentDto) {
    return this.sequelize.transaction(async (transaction) => {
      const row = await this.get(auth.businessId, id, transaction);

      assertDocumentStatus(row, [DocumentStatus.Posted], 'cancel');

      const { warnings } = await this.posting.reverseDocument(
        { businessId: auth.businessId, actorId: auth.actorId, movementDate: todayIst(), sourceDocType: 'stock_manipulation', sourceDocId: row.id },
        transaction,
      );

      await row.update(
        { status: DocumentStatus.Cancelled, cancelled_at: new Date(), cancelled_by: auth.actorId, cancel_reason: dto.cancel_reason, updated_by: auth.actorId },
        { transaction },
      );

      return { adjustment: row, warnings };
    });
  }

  private async type(businessId: string, id: string, transaction: Transaction) {
    const [type] = await this.sequelize.query<{ id: string; stock_manipulation_operator: string; is_active: boolean }>(
      'SELECT id, stock_manipulation_operator, is_active FROM inventorymgmt.stock_manipulation_type WHERE business_id = $1 AND id = $2',
      { bind: [businessId, id], type: QueryTypes.SELECT, transaction },
    );

    if (!type) throw new BadRequestException({ message: 'Adjustment type not found', details: { code: 'STOCK_MANIPULATION_TYPE_NOT_FOUND' } });
    if (!type.is_active) throw new BadRequestException({ message: 'Adjustment type is inactive', details: { code: 'INACTIVE_REFERENCE' } });

    return type;
  }
}
