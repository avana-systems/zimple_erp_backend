import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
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
import { StockMovementInput } from '../stock-register/stock-register.interface';
import { CreatePhysicalStockTakingDto, PhysicalStockTakingQueryDto, UpsertStockCountLinesDto } from './physical-stock-taking.dto';
import { IPhysicalStockTaking } from './physical-stock-taking.interface';
import { PhysicalStockTakingDetailModel, PhysicalStockTakingModel } from './physical-stock-taking.model';

/**
 * Physical stock count (SRD §3.3 F, client PhysicalStockTaking). Count lines are captured on a draft;
 * posting re-reads the register, stores the variance per lot and posts stock_take_in / stock_take_out.
 */
@Injectable()
export class PhysicalStockTakingService {
  constructor(
    @InjectModel(PhysicalStockTakingModel) private readonly model: typeof PhysicalStockTakingModel,
    @InjectModel(PhysicalStockTakingDetailModel) private readonly lineModel: typeof PhysicalStockTakingDetailModel,
    private readonly context: PostingContextService,
    private readonly posting: StockPostingService,
    private readonly sequelize: Sequelize,
  ) {}

  async list(businessId: string, query: PhysicalStockTakingQueryDto) {
    const where: WhereOptions<IPhysicalStockTaking> = { business_id: businessId };

    if (query.location_master_id) Object.assign(where, { location_master_id: query.location_master_id });
    if (query.status) Object.assign(where, { status: query.status });

    const { rows, count } = await this.model.findAndCountAll({
      where,
      order: [['physical_stock_taking_code', 'DESC']],
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    });

    return PaginationResponse.of(rows, count, query.page, query.pageSize);
  }

  async getDetail(businessId: string, id: string) {
    const header = await this.header(businessId, id);
    const lines = await this.lineModel.findAll({ where: { business_id: businessId, physical_stock_taking_id: id }, order: [['created_at', 'ASC']] });

    return { ...header.toJSON(), lines };
  }

  create(auth: BusinessAuthUser, dto: CreatePhysicalStockTakingDto) {
    return this.sequelize.transaction(async (transaction) => {
      const location = await this.context.location(auth.businessId, dto.location_master_id, transaction);
      const countDate = dto.count_date ?? todayIst();

      await this.context.yearFor(auth.businessId, location.legal_entity_master_id, countDate, transaction);

      return this.model.create(
        {
          business_id: auth.businessId,
          physical_stock_taking_code: await nextBusinessCode(this.sequelize, transaction, 'inventorymgmt.physical_stock_taking', 'physical_stock_taking_code', auth.businessId),
          location_master_id: location.id,
          count_date: countDate,
          remarks: dto.remarks ?? null,
          created_by: auth.actorId,
        },
        { transaction },
      );
    });
  }

  async upsertLines(auth: BusinessAuthUser, id: string, dto: UpsertStockCountLinesDto) {
    await this.sequelize.transaction(async (transaction) => {
      const header = await this.header(auth.businessId, id, transaction);

      assertDocumentStatus(header, [DocumentStatus.Draft], 'edit');

      for (const line of dto.lines) {
        if (D(line.item_child_qty).isNegative()) {
          throw new BadRequestException({ message: 'Counted quantity cannot be negative', details: { code: 'INVALID_QTY' } });
        }

        const lot = await this.lot(auth.businessId, line.item_child_barcode_id, transaction);
        const systemQty = await this.posting.onHand(auth.businessId, header.location_master_id, lot.id, transaction);
        const values = {
          item_master_id: lot.item_master_id,
          item_child_barcode: lot.item_child_barcode,
          system_qty: systemQty,
          item_child_qty: qty(line.item_child_qty),
          variance_qty: qty(D(line.item_child_qty).minus(systemQty)),
          item_child_purchase_rate: lot.item_child_purchase_rate,
          item_child_mrp: lot.item_child_mrp,
        };
        const existing = await this.lineModel.findOne({
          where: { business_id: auth.businessId, physical_stock_taking_id: id, item_child_barcode_id: lot.id },
          transaction,
        });

        if (existing) await existing.update(values, { transaction });
        else await this.lineModel.create({ business_id: auth.businessId, physical_stock_taking_id: id, item_child_barcode_id: lot.id, ...values }, { transaction });
      }

      await header.update({ updated_by: auth.actorId }, { transaction });
    });

    return this.getDetail(auth.businessId, id);
  }

  async removeLine(auth: BusinessAuthUser, id: string, lineId: string) {
    await this.sequelize.transaction(async (transaction) => {
      const header = await this.header(auth.businessId, id, transaction);

      assertDocumentStatus(header, [DocumentStatus.Draft], 'edit');

      const deleted = await this.lineModel.destroy({ where: { business_id: auth.businessId, physical_stock_taking_id: id, id: lineId }, transaction });

      if (!deleted) throw new NotFoundException({ message: 'Count line not found', details: { code: 'LINE_NOT_FOUND' } });
    });

    return this.getDetail(auth.businessId, id);
  }

  post(auth: BusinessAuthUser, id: string) {
    return this.sequelize.transaction(async (transaction) => {
      const header = await this.header(auth.businessId, id, transaction);

      assertDocumentStatus(header, [DocumentStatus.Draft], 'post');

      const location = await this.context.location(auth.businessId, header.location_master_id, transaction);

      await this.context.yearFor(auth.businessId, location.legal_entity_master_id, header.count_date, transaction);

      const lines = await this.lineModel.findAll({ where: { business_id: auth.businessId, physical_stock_taking_id: id }, transaction });

      if (!lines.length) throw new BadRequestException({ message: 'Add counted lines before posting', details: { code: 'NO_LINES' } });

      const movements: StockMovementInput[] = [];

      for (const line of lines) {
        const systemQty = await this.posting.onHand(auth.businessId, header.location_master_id, line.item_child_barcode_id, transaction);
        const variance = D(line.item_child_qty).minus(systemQty);

        await line.update({ system_qty: systemQty, variance_qty: qty(variance) }, { transaction });

        if (!variance.isZero()) {
          movements.push({
            location_master_id: header.location_master_id,
            item_master_id: line.item_master_id,
            item_child_barcode_id: line.item_child_barcode_id,
            qty: variance.toString(),
            movement_type: variance.isPositive() ? 'stock_take_in' : 'stock_take_out',
            source_line_id: line.id,
          });
        }
      }

      const result = await this.posting.post(
        { businessId: auth.businessId, actorId: auth.actorId, movementDate: header.count_date, sourceDocType: 'physical_stock_taking', sourceDocId: id },
        movements,
        transaction,
      );

      await header.update({ status: DocumentStatus.Posted, posted_at: new Date(), posted_by: auth.actorId, updated_by: auth.actorId }, { transaction });

      return { stock_taking: header, lines_with_variance: movements.length, warnings: result.warnings };
    });
  }

  cancel(auth: BusinessAuthUser, id: string, dto: CancelDocumentDto) {
    return this.sequelize.transaction(async (transaction) => {
      const header = await this.header(auth.businessId, id, transaction);

      assertDocumentStatus(header, [DocumentStatus.Draft, DocumentStatus.Posted], 'cancel');

      const result =
        header.status === DocumentStatus.Posted
          ? await this.posting.reverseDocument(
              { businessId: auth.businessId, actorId: auth.actorId, movementDate: todayIst(), sourceDocType: 'physical_stock_taking', sourceDocId: id },
              transaction,
            )
          : { warnings: [] };

      await header.update(
        { status: DocumentStatus.Cancelled, cancelled_at: new Date(), cancelled_by: auth.actorId, cancel_reason: dto.cancel_reason, updated_by: auth.actorId },
        { transaction },
      );

      return { stock_taking: header, warnings: result.warnings };
    });
  }

  private async header(businessId: string, id: string, transaction?: Transaction): Promise<PhysicalStockTakingModel> {
    const header = await this.model.findOne({ where: { business_id: businessId, id }, transaction, lock: transaction?.LOCK.UPDATE });

    if (!header) throw new NotFoundException({ message: 'Stock count not found', details: { code: 'STOCK_TAKING_NOT_FOUND' } });

    return header;
  }

  private async lot(businessId: string, lotId: string, transaction: Transaction) {
    const [lot] = await this.sequelize.query<{
      id: string;
      item_master_id: string;
      item_child_barcode: string;
      item_child_purchase_rate: string;
      item_child_mrp: string | null;
    }>(
      'SELECT id, item_master_id, item_child_barcode, item_child_purchase_rate, item_child_mrp FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND id = $2',
      { bind: [businessId, lotId], type: QueryTypes.SELECT, transaction },
    );

    if (!lot) throw new BadRequestException({ message: 'Lot not found', details: { code: 'LOT_NOT_FOUND', item_child_barcode_id: lotId } });

    return lot;
  }
}
