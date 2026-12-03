import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { randomUUID } from 'crypto';
import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, qty } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { PostingContextService } from '../stock-register/posting-context.service';
import { StockPostingService } from '../stock-register/stock-posting.service';
import { CreateQuarantineDto, QuarantineActionDto, QuarantineQueryDto } from './stock-quarantine.dto';
import { StockQuarantineModel } from './stock-quarantine.model';

/**
 * Damaged / quarantine stock (SRD 5.33). Quarantining moves the quantity out of sellable stock (quarantine_out);
 * released quantity comes back (quarantine_in); written-off quantity stays out for good.
 */
@Injectable()
export class StockQuarantineService {
  constructor(
    @InjectModel(StockQuarantineModel) private readonly records: typeof StockQuarantineModel,
    private readonly context: PostingContextService,
    private readonly posting: StockPostingService,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string, q: QuarantineQueryDto) {
    const w = new SqlWhere('q.business_id = $1', businessId).add('q.location_master_id = ?', q.location_master_id).add('q.item_master_id = ?', q.item_master_id).add('q.status = ?', q.status);

    return sqlPage(
      this.sequelize,
      `SELECT q.*, im.item_name, c.item_child_barcode, (q.item_qty - q.released_qty - q.written_off_qty) AS open_qty
         FROM inventorymgmt.stock_quarantine q
         JOIN inventorymgmt.item_master im ON im.business_id = q.business_id AND im.id = q.item_master_id
         JOIN inventorymgmt.item_child_barcode c ON c.business_id = q.business_id AND c.id = q.item_child_barcode_id
        WHERE ${w.sql}`,
      w.bind,
      'q.created_at DESC',
      q.page,
      q.pageSize,
    );
  }

  create(auth: BusinessAuthUser, dto: CreateQuarantineDto) {
    return this.sequelize.transaction(async (t) => {
      if (D(dto.item_qty).lte(0)) throw new BadRequestException({ message: 'Quantity must be greater than zero', details: { code: 'INVALID_QTY' } });

      const location = await this.context.location(auth.businessId, dto.location_master_id, t);
      const id = randomUUID();

      await this.posting.post(
        { businessId: auth.businessId, actorId: auth.actorId, movementDate: todayIst(), sourceDocType: 'stock_quarantine', sourceDocId: id },
        [{ location_master_id: location.id, item_master_id: dto.item_master_id, item_child_barcode_id: dto.item_child_barcode_id, qty: D(dto.item_qty).neg().toString(), movement_type: 'quarantine_out', source_line_id: id }],
        t,
      );

      return this.records.create(
        {
          business_id: auth.businessId,
          id,
          stock_quarantine_code: await nextBusinessCode(this.sequelize, t, 'inventorymgmt.stock_quarantine', 'stock_quarantine_code', auth.businessId),
          location_master_id: location.id,
          item_master_id: dto.item_master_id,
          item_child_barcode_id: dto.item_child_barcode_id,
          item_qty: qty(dto.item_qty),
          reason: dto.reason,
          source_doc_type: 'manual',
          status: 'quarantined',
          created_by: auth.actorId,
        },
        { transaction: t },
      );
    });
  }

  /** Back to sellable stock. */
  release(auth: BusinessAuthUser, id: string, dto: QuarantineActionDto) {
    return this.sequelize.transaction(async (t) => {
      const rec = await this.open(auth.businessId, id, dto.qty, t);

      await this.posting.post(
        { businessId: auth.businessId, actorId: auth.actorId, movementDate: todayIst(), sourceDocType: 'stock_quarantine', sourceDocId: id },
        [{ location_master_id: rec.location_master_id, item_master_id: rec.item_master_id, item_child_barcode_id: rec.item_child_barcode_id, qty: qty(dto.qty), movement_type: 'quarantine_in', source_line_id: id }],
        t,
      );

      return this.settle(rec, { released_qty: qty(D(rec.released_qty).plus(dto.qty)) }, auth, t);
    });
  }

  /** Destroyed / returned to scrap: stays out of stock. */
  writeOff(auth: BusinessAuthUser, id: string, dto: QuarantineActionDto) {
    return this.sequelize.transaction(async (t) => {
      const rec = await this.open(auth.businessId, id, dto.qty, t);

      return this.settle(rec, { written_off_qty: qty(D(rec.written_off_qty).plus(dto.qty)) }, auth, t);
    });
  }

  private async open(businessId: string, id: string, amount: string, t: Transaction) {
    const rec = await this.records.findOne({ where: { business_id: businessId, id }, transaction: t, lock: t.LOCK.UPDATE });

    if (!rec) throw new NotFoundException({ message: 'Quarantine record not found', details: { code: 'QUARANTINE_NOT_FOUND' } });
    if (rec.status !== 'quarantined') throw new ConflictException({ message: 'Quarantine record is closed', details: { code: 'INVALID_DOCUMENT_STATUS' } });

    const open = D(rec.item_qty).minus(rec.released_qty).minus(rec.written_off_qty);

    if (D(amount).lte(0) || D(amount).gt(open)) throw new BadRequestException({ message: `Quantity must be between 0 and ${qty(open)}`, details: { code: 'INVALID_QTY', open_qty: qty(open) } });

    return rec;
  }

  private async settle(rec: StockQuarantineModel, change: Record<string, string>, auth: BusinessAuthUser, t: Transaction) {
    const released = D(change.released_qty ?? rec.released_qty);
    const writtenOff = D(change.written_off_qty ?? rec.written_off_qty);

    return rec.update({ ...change, status: released.plus(writtenOff).gte(rec.item_qty) ? 'closed' : 'quarantined', updated_by: auth.actorId }, { transaction: t });
  }
}
