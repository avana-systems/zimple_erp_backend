import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, money, qty, rate4 } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { PurchaseOrderRegisterService } from '../purchase-order-register/purchase-order-register.service';
import { CompareQuotationsQueryDto, CreateSupplierQuotationDto, SelectQuotationDto, SupplierQuotationQueryDto } from './supplier-quotation-register.dto';
import { SupplierQuotationRegisterDetailsModel, SupplierQuotationRegisterModel } from './supplier-quotation-register.model';

/** Supplier quotations and comparison (SRD 4.14); the chosen quote becomes a draft purchase order. */
@Injectable()
export class SupplierQuotationRegisterService {
  constructor(
    @InjectModel(SupplierQuotationRegisterModel) private readonly headers: typeof SupplierQuotationRegisterModel,
    @InjectModel(SupplierQuotationRegisterDetailsModel) private readonly lines: typeof SupplierQuotationRegisterDetailsModel,
    private readonly accounts: AccountsMasterService,
    private readonly orders: PurchaseOrderRegisterService,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string, q: SupplierQuotationQueryDto) {
    const w = new SqlWhere('h.business_id = $1', businessId)
      .add('h.account_master_id = ?', q.account_master_id)
      .add('h.purchase_requisition_register_id = ?', q.purchase_requisition_register_id)
      .add('h.status = ?', q.status);

    return sqlPage(
      this.sequelize,
      `SELECT h.*, a.acc_name AS supplier_name FROM purchasemgmt.supplier_quotation_register h
         JOIN accounts.accounts_master a ON a.business_id = h.business_id AND a.id = h.account_master_id WHERE ${w.sql}`,
      w.bind,
      'h.quotation_date DESC',
      q.page,
      q.pageSize,
    );
  }

  async getDetail(businessId: string, id: string) {
    const header = await this.headers.findOne({ where: { business_id: businessId, id } });

    if (!header) throw new NotFoundException({ message: 'Supplier quotation not found', details: { code: 'SUPPLIER_QUOTATION_NOT_FOUND' } });

    const lines = await this.lines.findAll({ where: { business_id: businessId, supplier_quotation_register_id: id }, order: [['line_no', 'ASC']] });

    return { ...header.toJSON(), lines };
  }

  async create(auth: BusinessAuthUser, dto: CreateSupplierQuotationDto) {
    const id = await this.sequelize.transaction(async (t) => {
      await this.accounts.getSupplier(auth.businessId, dto.account_master_id, t);

      const header = await this.headers.create(
        {
          business_id: auth.businessId,
          supplier_quotation_register_code: await nextBusinessCode(this.sequelize, t, 'purchasemgmt.supplier_quotation_register', 'supplier_quotation_register_code', auth.businessId),
          quotation_no: dto.quotation_no ?? null,
          quotation_date: dto.quotation_date ?? todayIst(),
          valid_until: dto.valid_until ?? null,
          account_master_id: dto.account_master_id,
          location_master_id: dto.location_master_id,
          purchase_requisition_register_id: dto.purchase_requisition_register_id ?? null,
          delivery_days: dto.delivery_days ?? null,
          payment_terms: dto.payment_terms ?? null,
          freight: money(dto.freight ?? 0),
          remarks: dto.remarks ?? null,
          status: 'received',
          created_by: auth.actorId,
        },
        { transaction: t },
      );

      await this.lines.bulkCreate(
        dto.lines.map((l, i) => ({
          business_id: auth.businessId,
          supplier_quotation_register_id: header.id,
          line_no: i + 1,
          item_master_id: l.item_master_id,
          quoted_qty: qty(l.quoted_qty),
          rate: rate4(l.rate),
          discount_pct: D(l.discount_pct ?? 0).toFixed(4),
          gst_rate: D(l.gst_rate ?? 0).toFixed(4),
          net_rate: rate4(D(l.rate).times(D(100).minus(l.discount_pct ?? 0)).div(100)),
          mrp: l.mrp ? money(l.mrp) : null,
          purchase_requisition_register_details_id: l.purchase_requisition_register_details_id ?? null,
          remarks: l.remarks ?? null,
        })),
        { transaction: t },
      );

      return header.id;
    });

    return this.getDetail(auth.businessId, id);
  }

  /** Side-by-side: every live quote per item, cheapest (net rate incl. GST) first, with the best flagged. */
  async compare(businessId: string, q: CompareQuotationsQueryDto) {
    if (!q.purchase_requisition_register_id && !q.item_master_id) {
      throw new BadRequestException({ message: 'Send purchase_requisition_register_id or item_master_id', details: { code: 'FILTER_REQUIRED' } });
    }

    const rows = await this.sequelize.query<Record<string, unknown> & { item_master_id: string; landed_rate: string }>(
      `SELECT d.item_master_id, im.item_name, h.id AS supplier_quotation_register_id, h.quotation_no, h.account_master_id, a.acc_name AS supplier_name,
              h.delivery_days, h.payment_terms, h.valid_until, d.id AS line_id, d.quoted_qty, d.rate, d.discount_pct, d.net_rate, d.gst_rate,
              round(d.net_rate * (1 + d.gst_rate / 100), 4) AS landed_rate, d.mrp, h.status
         FROM purchasemgmt.supplier_quotation_register_details d
         JOIN purchasemgmt.supplier_quotation_register h ON h.business_id = d.business_id AND h.id = d.supplier_quotation_register_id
         JOIN accounts.accounts_master a ON a.business_id = h.business_id AND a.id = h.account_master_id
         JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
        WHERE d.business_id = $1 AND h.status IN ('received', 'selected') AND (h.valid_until IS NULL OR h.valid_until >= CURRENT_DATE)
          AND ($2::uuid IS NULL OR h.purchase_requisition_register_id = $2) AND ($3::uuid IS NULL OR d.item_master_id = $3)
        ORDER BY im.item_name, landed_rate, h.delivery_days NULLS LAST`,
      { bind: [businessId, q.purchase_requisition_register_id ?? null, q.item_master_id ?? null], type: QueryTypes.SELECT },
    );
    const items = new Map<string, { item_master_id: string; item_name: unknown; quotes: Record<string, unknown>[] }>();

    for (const r of rows) {
      const entry = items.get(r.item_master_id) ?? { item_master_id: r.item_master_id, item_name: r.item_name, quotes: [] };

      entry.quotes.push({ ...r, is_lowest: entry.quotes.length === 0 });
      items.set(r.item_master_id, entry);
    }

    return [...items.values()];
  }

  async select(auth: BusinessAuthUser, id: string, dto: SelectQuotationDto) {
    const quote = await this.getDetail(auth.businessId, id);

    if (quote.status !== 'received') throw new ConflictException({ message: `Quotation is ${quote.status}`, details: { code: 'INVALID_DOCUMENT_STATUS' } });

    const chosen = quote.lines.filter((l) => !dto.line_ids || dto.line_ids.includes(l.id));

    if (!chosen.length) throw new BadRequestException({ message: 'No lines selected', details: { code: 'NO_LINES' } });

    const po = await this.orders.create(auth, {
      location_master_id: quote.location_master_id,
      account_master_id: quote.account_master_id,
      purchase_order_date: dto.purchase_order_date ?? todayIst(),
      freight: quote.freight,
      remarks: `From supplier quotation ${quote.quotation_no ?? quote.supplier_quotation_register_code}`,
      lines: chosen.map((l) => ({ item_master_id: l.item_master_id, item_child_qty: l.quoted_qty, item_child_purchase_rate: l.rate, discount_pct: l.discount_pct, item_child_mrp: l.mrp ?? undefined })),
    } as never);

    await this.sequelize.transaction(async (t) => {
      await this.headers.update({ status: 'selected', updated_by: auth.actorId }, { where: { business_id: auth.businessId, id }, transaction: t });
      await this.lines.update({ is_selected: true }, { where: { business_id: auth.businessId, id: chosen.map((l) => l.id) }, transaction: t });
    });

    return { quotation: await this.getDetail(auth.businessId, id), purchase_order_register_id: po.id, purchase_order_no: (po as Record<string, unknown>).purchase_order_no };
  }

  async reject(auth: BusinessAuthUser, id: string) {
    const [, meta] = await this.sequelize.query(
      `UPDATE purchasemgmt.supplier_quotation_register SET status = 'rejected', updated_by = $3, updated_at = now() WHERE business_id = $1 AND id = $2 AND status = 'received'`,
      { bind: [auth.businessId, id, auth.actorId] },
    );

    if (!(meta as { rowCount?: number })?.rowCount) throw new ConflictException({ message: 'Only a received quotation can be rejected', details: { code: 'INVALID_DOCUMENT_STATUS' } });

    return this.getDetail(auth.businessId, id);
  }
}
