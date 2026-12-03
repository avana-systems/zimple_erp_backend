import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { nextDocNo } from '../../../common/utils/doc-number.util';
import { assertDocumentStatus, DocumentStatus, todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, money, qty, rate4 } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { PostingContextService } from '../stock-register/posting-context.service';
import { StockPostingService } from '../stock-register/stock-posting.service';
import { StockMovementInput, StockWarning } from '../stock-register/stock-register.interface';
import { CreateStockVoucherDto, StockVoucherQueryDto } from './stock-voucher.dto';
import { StockVoucherDetailsModel, StockVoucherModel } from './stock-voucher.model';

const PREFIX: Record<string, string> = { consumption: 'CV', wastage: 'WV', theft: 'TV', material_issue: 'MI', material_receipt: 'MR' };

/** Stock vouchers (SRD 5.25-5.28): issues leave stock with their own movement type; material receipts bring it in. */
@Injectable()
export class StockVoucherService {
  constructor(
    @InjectModel(StockVoucherModel) private readonly vouchers: typeof StockVoucherModel,
    @InjectModel(StockVoucherDetailsModel) private readonly lines: typeof StockVoucherDetailsModel,
    private readonly context: PostingContextService,
    private readonly posting: StockPostingService,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string, q: StockVoucherQueryDto) {
    const w = new SqlWhere('v.business_id = $1', businessId)
      .add('v.voucher_type = ?', q.voucher_type)
      .add('v.location_master_id = ?', q.location_master_id)
      .add('v.status = ?', q.status)
      .add('v.voucher_date >= ?::date', q.from)
      .add('v.voucher_date <= ?::date', q.to);

    return sqlPage(this.sequelize, `SELECT v.* FROM inventorymgmt.stock_voucher v WHERE ${w.sql}`, w.bind, 'v.voucher_date DESC, v.stock_voucher_code DESC', q.page, q.pageSize);
  }

  async getDetail(businessId: string, id: string) {
    const voucher = await this.voucher(businessId, id);
    const lines = await this.sequelize.query(
      `SELECT d.*, im.item_name FROM inventorymgmt.stock_voucher_details d JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
        WHERE d.business_id = $1 AND d.stock_voucher_id = $2 ORDER BY d.line_no`,
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );

    return { ...voucher.toJSON(), lines };
  }

  async create(auth: BusinessAuthUser, dto: CreateStockVoucherDto) {
    const { id, warnings } = await this.sequelize.transaction(async (t) => {
      const location = await this.context.location(auth.businessId, dto.location_master_id, t);
      const date = dto.voucher_date ?? todayIst();
      const year = await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date, t);
      const voucher = await this.vouchers.create(
        {
          business_id: auth.businessId,
          stock_voucher_code: await nextBusinessCode(this.sequelize, t, 'inventorymgmt.stock_voucher', 'stock_voucher_code', auth.businessId),
          voucher_type: dto.voucher_type,
          voucher_no: await nextDocNo(this.sequelize, t, 'inventorymgmt.stock_voucher', auth.businessId, year.id, PREFIX[dto.voucher_type], year.fy_label),
          voucher_date: date,
          location_master_id: location.id,
          financial_year_id: year.id,
          financial_year: year.fy_label,
          issued_to: dto.issued_to ?? null,
          reason: dto.reason ?? null,
          status: 'draft',
          created_by: auth.actorId,
        },
        { transaction: t },
      );

      await this.lines.bulkCreate(
        dto.lines.map((l, i) => {
          if (D(l.item_qty).lte(0)) throw new BadRequestException({ message: `Line ${i + 1}: quantity must be greater than zero`, details: { code: 'INVALID_QTY' } });
          if (dto.voucher_type === 'material_receipt' && !l.item_child_barcode_id && !l.item_pur_rate) {
            throw new BadRequestException({ message: `Line ${i + 1}: item_pur_rate is required for a new lot`, details: { code: 'RATE_REQUIRED' } });
          }

          return {
            business_id: auth.businessId,
            stock_voucher_id: voucher.id,
            line_no: i + 1,
            item_master_id: l.item_master_id,
            item_child_barcode_id: l.item_child_barcode_id ?? null,
            item_qty: qty(l.item_qty),
            item_pur_rate: l.item_pur_rate ? rate4(l.item_pur_rate) : null,
            item_mrp: l.item_mrp ? money(l.item_mrp) : null,
            item_sale_rate: l.item_sale_rate ? money(l.item_sale_rate) : null,
            batch_no: l.batch_no ?? null,
            expiry_date: l.expiry_date ?? null,
            remarks: l.remarks ?? null,
          };
        }),
        { transaction: t },
      );

      return { id: voucher.id, warnings: dto.post === false ? [] : await this.postInTransaction(auth, voucher.id, t) };
    });

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  async post(auth: BusinessAuthUser, id: string) {
    const warnings = await this.sequelize.transaction((t) => this.postInTransaction(auth, id, t));

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  async cancel(auth: BusinessAuthUser, id: string, dto: CancelDocumentDto) {
    await this.sequelize.transaction(async (t) => {
      const v = await this.voucher(auth.businessId, id, t);

      assertDocumentStatus(v, [DocumentStatus.Draft, DocumentStatus.Posted], 'cancel');
      if (v.status === 'posted') {
        await this.posting.reverseDocument({ businessId: auth.businessId, actorId: auth.actorId, movementDate: todayIst(), sourceDocType: 'stock_voucher', sourceDocId: id }, t);
      }
      await v.update({ status: 'cancelled', cancelled_at: new Date(), cancelled_by: auth.actorId, cancel_reason: dto.cancel_reason, updated_by: auth.actorId }, { transaction: t });
    });

    return this.getDetail(auth.businessId, id);
  }

  private async postInTransaction(auth: BusinessAuthUser, id: string, t: Transaction): Promise<StockWarning[]> {
    const v = await this.voucher(auth.businessId, id, t);

    assertDocumentStatus(v, [DocumentStatus.Draft], 'post');

    const location = await this.context.location(auth.businessId, v.location_master_id, t);

    await this.context.yearFor(auth.businessId, location.legal_entity_master_id, v.voucher_date, t);

    const lines = await this.lines.findAll({ where: { business_id: auth.businessId, stock_voucher_id: id }, order: [['line_no', 'ASC']], transaction: t });
    const inward = v.voucher_type === 'material_receipt';
    const ctx = { businessId: auth.businessId, actorId: auth.actorId, movementDate: v.voucher_date, sourceDocType: 'stock_voucher' as const, sourceDocId: id };
    const warnings: StockWarning[] = [];
    let total = new Decimal(0);

    for (const line of lines) {
      const movements: StockMovementInput[] = [];
      let cost: string;

      if (inward) {
        movements.push({
          location_master_id: location.id,
          item_master_id: line.item_master_id,
          item_child_barcode_id: line.item_child_barcode_id,
          lot: line.item_child_barcode_id
            ? undefined
            : { item_child_purchase_rate: line.item_pur_rate!, item_child_mrp: line.item_mrp, item_child_sales_rate: line.item_sale_rate, batch_no: line.batch_no, expiry_date: line.expiry_date },
          qty: line.item_qty,
          movement_type: 'material_receipt',
          source_line_id: line.id,
        });
        cost = line.item_pur_rate ?? (await this.lotCost(auth.businessId, line.item_child_barcode_id!, t));
      } else {
        const picks = line.item_child_barcode_id
          ? [{ item_child_barcode_id: line.item_child_barcode_id, qty: line.item_qty, item_child_purchase_rate: await this.lotCost(auth.businessId, line.item_child_barcode_id, t) }]
          : await this.posting.allocate(auth.businessId, location.id, line.item_master_id, line.item_qty, t);

        for (const p of picks) {
          movements.push({
            location_master_id: location.id,
            item_master_id: line.item_master_id,
            item_child_barcode_id: p.item_child_barcode_id,
            qty: D(p.qty).neg().toString(),
            movement_type: v.voucher_type as 'consumption' | 'wastage' | 'theft' | 'material_issue',
            source_line_id: line.id,
          });
        }
        let value = D(0);

        for (const p of picks) value = value.plus(D(p.qty).times(p.item_child_purchase_rate));
        cost = value.div(line.item_qty).toFixed(4);
      }

      const result = await this.posting.post(ctx, movements, t);
      const value = D(line.item_qty).times(cost);

      warnings.push(...result.warnings);
      total = total.plus(value);
      await line.update(
        {
          unit_cost: rate4(cost),
          line_value: money(value),
          item_child_barcode_id: result.movements.length === 1 ? result.movements[0].item_child_barcode_id : line.item_child_barcode_id,
          item_child_barcode: result.movements.length === 1 ? result.movements[0].item_child_barcode : line.item_child_barcode,
        },
        { transaction: t },
      );
    }

    await v.update({ status: 'posted', posted_at: new Date(), posted_by: auth.actorId, total_value: money(total), updated_by: auth.actorId }, { transaction: t });

    return warnings;
  }

  private async lotCost(businessId: string, lotId: string, t: Transaction) {
    const [row] = await this.sequelize.query<{ item_child_purchase_rate: string }>('SELECT item_child_purchase_rate FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND id = $2', {
      bind: [businessId, lotId],
      type: QueryTypes.SELECT,
      transaction: t,
    });

    if (!row) throw new BadRequestException({ message: 'Lot not found', details: { code: 'LOT_NOT_FOUND' } });

    return row.item_child_purchase_rate;
  }

  private async voucher(businessId: string, id: string, transaction?: Transaction) {
    const row = await this.vouchers.findOne({ where: { business_id: businessId, id }, transaction, lock: transaction?.LOCK.UPDATE });

    if (!row) throw new NotFoundException({ message: 'Stock voucher not found', details: { code: 'STOCK_VOUCHER_NOT_FOUND' } });

    return row;
  }
}
