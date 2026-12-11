import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ActorPermissionService } from '../../../common/auth/actor-permission.service';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { nextDocNo } from '../../../common/utils/doc-number.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, money } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { toE164 } from '../../../common/utils/phone.util';
import { LoyaltyRedemption } from '../../customermgmt/customer-loyalty/customer-loyalty.interface';
import { CustomerLoyaltyService } from '../../customermgmt/customer-loyalty/customer-loyalty.service';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { StockMovementInput, StockWarning } from '../../inventorymgmt/stock-register/stock-register.interface';
import { SalesPaymentDto, SalesRegisterQueryDto } from '../sales-document/sales-document.dto';
import { CustomerRow, SalesContextService, SalesLineRequest } from '../sales-document/sales-context.service';
import { computeSalesTotals, SalesTotals } from '../sales-document/sales-tax.util';
import {
  CollectPaymentDto,
  CreateSalesBillDto,
  ProductSearchQueryDto,
  SyncSalesBillsDto,
  SyncStatusQueryDto,
  UpdateStatusControlDto,
} from './sales-register.dto';
import { SalesRegisterDetailsModel, SalesRegisterModel, SalesRegisterMopModel, SalesRegisterStatusControlModel } from './sales-register.model';

/** Source document tables a bill can be made from. */
export const SALES_SOURCE_TABLE: Record<string, { table: string; label: string }> = {
  sales_quotation: { table: 'sales_quotation_register', label: 'Quotation' },
  sales_order: { table: 'sales_order_register', label: 'Sales order' },
  sales_proforma: { table: 'sales_proforma_register', label: 'Proforma invoice' },
  sales_delivery_challan: { table: 'sales_delivery_challan_register', label: 'Delivery challan' },
};

interface PaymentPlan {
  rows: Record<string, unknown>[];
  paid: Decimal;
  change: Decimal;
  creditNotes: { id: string; amount: Decimal }[];
  /** "Loyalty Points" payment, applied after the bill is saved. */
  loyalty: LoyaltyRedemption | null;
}

/**
 * POS billing and the sales register (SRD 3.01-3.03 + POS dialogs). A bill is posted on save:
 * lots are picked FEFO unless scanned, stock leaves through the stock engine, split payments,
 * credit-note redemption and on-account credit are recorded. Voiding reverses everything.
 */
@Injectable()
export class SalesRegisterService {
  constructor(
    @InjectModel(SalesRegisterModel) private readonly bills: typeof SalesRegisterModel,
    @InjectModel(SalesRegisterDetailsModel) private readonly lines: typeof SalesRegisterDetailsModel,
    @InjectModel(SalesRegisterMopModel) private readonly mops: typeof SalesRegisterMopModel,
    @InjectModel(SalesRegisterStatusControlModel) private readonly statusControls: typeof SalesRegisterStatusControlModel,
    private readonly sales: SalesContextService,
    private readonly context: PostingContextService,
    private readonly posting: StockPostingService,
    private readonly permissions: ActorPermissionService,
    private readonly loyalty: CustomerLoyaltyService,
    private readonly sequelize: Sequelize,
  ) {}

  // ---------------------------------------------------------------- reads

  list(businessId: string, q: SalesRegisterQueryDto) {
    const w = new SqlWhere('s.business_id = $1', businessId)
      .add('s.location_master_id = ?', q.location_master_id)
      .add('s.counter_master_id = ?', q.counter_master_id)
      .add('s.cashier_shift_id = ?', q.cashier_shift_id)
      .add('s.customer_master_id = ?', q.customer_master_id)
      .add('s.sales_agent_master_id = ?', q.sales_agent_master_id)
      .add('s.status = ?', q.status)
      .add('s.payment_status = ?', q.payment_status)
      .add('s.business_date >= ?::date', q.from)
      .add('s.business_date <= ?::date', q.to)
      .add('(s.bill_num ILIKE ? OR s.customer_name ILIKE ? OR s.customer_phone ILIKE ?)', q.search ? `%${q.search}%` : undefined);

    return sqlPage(
      this.sequelize,
      `SELECT s.id, s.bill_num, s.business_date, s.sale_date_time, s.location_master_id, l.location_name, s.counter_master_id, s.customer_master_id,
              s.customer_name, s.customer_phone, s.total_amount, s.paid_amount, s.balance_due, s.payment_status, s.status, s.stock_posted, s.sync_flagged,
              (SELECT count(*)::int FROM salesmgmt.sales_register_details d WHERE d.business_id = s.business_id AND d.sales_register_id = s.id) AS line_count
         FROM salesmgmt.sales_register s
         JOIN mastercreations.location_master l ON l.business_id = s.business_id AND l.id = s.location_master_id
        WHERE ${w.sql}`,
      w.bind,
      's.sale_date_time DESC, s.sales_register_code DESC',
      q.page,
      q.pageSize,
    );
  }

  async getDetail(businessId: string, id: string) {
    const bill = await this.bill(businessId, id);
    const [lines, payments, status] = await Promise.all([
      this.sequelize.query(
        `SELECT d.*, im.item_name, h.item_hsn
           FROM salesmgmt.sales_register_details d
           JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
           LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
          WHERE d.business_id = $1 AND d.sales_register_id = $2 ORDER BY d.line_no`,
        { bind: [businessId, id], type: QueryTypes.SELECT },
      ),
      this.sequelize.query(
        `SELECT m.*, p.mop_name, p.mop_type FROM salesmgmt.sales_register_mop m
           JOIN accounts.mode_of_payment p ON p.business_id = m.business_id AND p.id = m.mode_of_payment_id
          WHERE m.business_id = $1 AND m.sales_register_id = $2 ORDER BY m.created_at`,
        { bind: [businessId, id], type: QueryTypes.SELECT },
      ),
      this.statusControls.findOne({ where: { business_id: businessId, sales_register_id: id } }),
    ]);

    return { ...bill.toJSON(), lines, payments, status_control: status };
  }

  /** Invoice preview / reprint payload (SRD: Invoice Preview, Reprint). */
  async print(auth: BusinessAuthUser, id: string, reprint: boolean) {
    if (reprint) {
      await this.sequelize.query(
        'UPDATE salesmgmt.sales_register SET reprint_count = reprint_count + 1, last_printed_at = now() WHERE business_id = $1 AND id = $2',
        { bind: [auth.businessId, id] },
      );
    }

    const detail = await this.getDetail(auth.businessId, id);
    const [seller] = await this.sequelize.query<Record<string, unknown>>(
      `SELECT b.business_name, l.location_name, l.address, l.city, l.pin, l.state_code, l.phone, g.gstin
         FROM mastercreations.business_master b
         JOIN mastercreations.location_master l ON l.business_id = b.id AND l.id = $2
         LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
        WHERE b.id = $1`,
      { bind: [auth.businessId, detail.location_master_id], type: QueryTypes.SELECT },
    );
    const taxSummary = await this.sequelize.query(
      `SELECT item_gst_rate AS gst_rate, sum(taxable_value) AS taxable_value, sum(cgst_amount) AS cgst_amount, sum(sgst_amount) AS sgst_amount,
              sum(igst_amount) AS igst_amount, sum(cess_amount) AS cess_amount
         FROM salesmgmt.sales_register_details WHERE business_id = $1 AND sales_register_id = $2 GROUP BY item_gst_rate ORDER BY item_gst_rate`,
      { bind: [auth.businessId, id], type: QueryTypes.SELECT },
    );

    return {
      seller,
      bill: detail,
      tax_summary: taxSummary,
      savings: money(D(detail.discount_total).plus(detail.other_discounts)),
      copy: reprint ? `DUPLICATE (reprint ${detail.reprint_count})` : 'ORIGINAL',
    };
  }

  /** POS product search: items with on-hand at the location and current price (SRD: Product Search). */
  productSearch(businessId: string, q: ProductSearchQueryDto) {
    return this.sequelize.query(
      `SELECT im.id AS item_master_id, im.item_name, im.item_print_name, im.item_master_product_code, im.item_default_mrp, im.item_default_sales_rate,
              (SELECT b.item_barcode FROM inventorymgmt.item_barcode b WHERE b.business_id = im.business_id AND b.item_master_id = im.id ORDER BY b.is_primary DESC LIMIT 1) AS item_barcode,
              COALESCE((SELECT sum(r.item_qty) FROM inventorymgmt.stock_register r WHERE r.business_id = im.business_id AND r.item_master_id = im.id AND r.location_master_id = $2), 0) AS on_hand,
              (SELECT json_agg(json_build_object('item_child_barcode_id', c.id, 'item_child_barcode', c.item_child_barcode, 'item_qty', r.item_qty,
                       'item_child_mrp', c.item_child_mrp, 'item_child_sales_rate', c.item_child_sales_rate, 'expiry_date', c.expiry_date) ORDER BY c.expiry_date NULLS LAST, c.created_at)
                 FROM inventorymgmt.stock_register r JOIN inventorymgmt.item_child_barcode c ON c.business_id = r.business_id AND c.id = r.item_child_barcode_id
                WHERE r.business_id = im.business_id AND r.item_master_id = im.id AND r.location_master_id = $2 AND r.item_qty > 0) AS lots
         FROM inventorymgmt.item_master im
        WHERE im.business_id = $1 AND im.is_active AND (
              im.item_name ILIKE $3 OR im.item_print_name ILIKE $3 OR im.item_alias ILIKE $3 OR im.item_master_product_code = $4
              OR EXISTS (SELECT 1 FROM inventorymgmt.item_barcode b WHERE b.business_id = im.business_id AND b.item_master_id = im.id AND b.item_barcode = $4)
              OR EXISTS (SELECT 1 FROM inventorymgmt.item_child_barcode c WHERE c.business_id = im.business_id AND c.item_master_id = im.id AND c.item_child_barcode = $4))
        ORDER BY im.item_name LIMIT 25`,
      { bind: [businessId, q.location_master_id, `%${q.q}%`, q.q.trim()], type: QueryTypes.SELECT },
    );
  }

  /** Offline / sync status for a counter (SRD: Offline/Sync Status). */
  async syncStatus(businessId: string, q: SyncStatusQueryDto) {
    const w = new SqlWhere('business_id = $1', businessId).add('counter_master_id = ?', q.counter_master_id).add('location_master_id = ?', q.location_master_id);
    const [row] = await this.sequelize.query<Record<string, unknown>>(
      `SELECT now() AS server_time, max(sale_date_time) AS last_bill_at, count(*) FILTER (WHERE offline_created_at IS NOT NULL)::int AS offline_bills,
              count(*) FILTER (WHERE sync_flagged)::int AS flagged_bills
         FROM salesmgmt.sales_register WHERE ${w.sql}`,
      { bind: w.bind, type: QueryTypes.SELECT },
    );
    const shift = q.counter_master_id
      ? (
          await this.sequelize.query('SELECT id, cashier_shift_code, opened_at, business_date FROM salesmgmt.cashier_shift WHERE business_id = $1 AND counter_master_id = $2 AND status = $3', {
            bind: [businessId, q.counter_master_id, 'open'],
            type: QueryTypes.SELECT,
          })
        )[0] ?? null
      : null;

    return { ...row, open_shift: shift };
  }

  // ---------------------------------------------------------------- writes

  async create(auth: BusinessAuthUser, dto: CreateSalesBillDto) {
    if (dto.client_bill_uuid) {
      const existing = await this.bills.findOne({ where: { business_id: auth.businessId, client_bill_uuid: dto.client_bill_uuid } });

      if (existing) return { ...(await this.getDetail(auth.businessId, existing.id)), duplicate: true, change_returned: existing.change_returned, warnings: [] };
    }

    const result = await this.sequelize.transaction((transaction) => this.createInTransaction(auth, dto, transaction));

    return { ...(await this.getDetail(auth.businessId, result.id)), change_returned: result.change, warnings: result.warnings };
  }

  /** Bulk upload of offline bills; each bill commits on its own (SRD: Offline/Sync). */
  async sync(auth: BusinessAuthUser, dto: SyncSalesBillsDto) {
    const results = [];

    for (const bill of dto.bills) {
      if (!bill.client_bill_uuid) {
        results.push({ client_bill_uuid: null, status: 'error', error: 'client_bill_uuid is required for sync' });
        continue;
      }
      try {
        const created = await this.create(auth, { ...bill, offline_created_at: bill.offline_created_at ?? new Date().toISOString() });

        results.push({ client_bill_uuid: bill.client_bill_uuid, status: 'duplicate' in created ? 'duplicate' : 'created', sales_register_id: created.id, bill_num: created.bill_num, sync_flagged: created.sync_flagged });
      } catch (error) {
        const e = error as { message?: string; response?: { details?: { code?: string } } };

        results.push({ client_bill_uuid: bill.client_bill_uuid, status: 'error', error: e.message, code: e.response?.details?.code });
      }
    }

    return { results, created: results.filter((r) => r.status === 'created').length, failed: results.filter((r) => r.status === 'error').length };
  }

  async collectPayment(auth: BusinessAuthUser, id: string, dto: CollectPaymentDto) {
    await this.sequelize.transaction(async (transaction) => {
      const bill = await this.bill(auth.businessId, id, transaction);

      if (bill.status !== 'posted') throw new ConflictException({ message: 'Bill is cancelled', details: { code: 'INVALID_DOCUMENT_STATUS' } });
      if (D(bill.balance_due).lte(0)) throw new ConflictException({ message: 'Bill is fully paid', details: { code: 'ALREADY_PAID' } });

      const shiftId = dto.counter_master_id ? (await this.sales.openShift(auth.businessId, dto.counter_master_id, bill.location_master_id, transaction)).id : null;
      const plan = await this.planPayments(auth, dto.payments, D(bill.balance_due), bill.customer_master_id, shiftId, true, transaction);

      await this.applyPayments(auth, bill.id, plan, transaction);

      const paid = D(bill.paid_amount).plus(Decimal.min(plan.paid, bill.balance_due));
      const balance = D(bill.total_amount).minus(paid);

      await bill.update(
        { paid_amount: money(paid), balance_due: money(balance), payment_status: balance.lte(0) ? 'paid' : 'partial', updated_by: auth.actorId },
        { transaction },
      );
    });

    return this.getDetail(auth.businessId, id);
  }

  async updateStatusControl(auth: BusinessAuthUser, id: string, dto: UpdateStatusControlDto) {
    await this.sequelize.transaction(async (transaction) => {
      await this.bill(auth.businessId, id, transaction);

      let row = await this.statusControls.findOne({ where: { business_id: auth.businessId, sales_register_id: id }, transaction });

      if (!row) {
        row = await this.statusControls.create(
          {
            business_id: auth.businessId,
            sales_register_id: id,
            status_control_code: await nextBusinessCode(this.sequelize, transaction, 'salesmgmt.sales_register_status_control', 'status_control_code', auth.businessId),
            created_by: auth.actorId,
          },
          { transaction },
        );
      }

      const changes: Record<string, unknown> = { updated_by: auth.actorId };

      for (const flag of ['is_order_received', 'is_order_packed', 'is_order_dispatched', 'is_order_delivered', 'is_payment_complete'] as const) {
        if (dto[flag] !== undefined) {
          changes[flag] = dto[flag];
          changes[`${flag}_timestamp`] = dto[flag] ? new Date() : null;
        }
      }
      if (dto.customer_otp !== undefined) changes.customer_otp = dto.customer_otp;
      if (dto.customer_signature_url !== undefined) changes.customer_signature_url = dto.customer_signature_url;
      if (dto.is_order_delivered && row.customer_otp && dto.customer_otp !== undefined && dto.customer_otp !== row.customer_otp) {
        throw new BadRequestException({ message: 'Delivery OTP does not match', details: { code: 'OTP_MISMATCH' } });
      }

      await row.update(changes, { transaction });

      const done = (row.is_order_delivered && row.is_payment_complete) || false;

      await this.bills.update({ is_sales_life_cycle_complete: done }, { where: { business_id: auth.businessId, id }, transaction });
    });

    return this.getDetail(auth.businessId, id);
  }

  /** Void a bill (SRD 3.03): same business day, no live returns; stock, credit notes and commission are reversed. */
  async cancel(auth: BusinessAuthUser, id: string, dto: CancelDocumentDto) {
    const warnings = await this.sequelize.transaction(async (transaction) => {
      const bill = await this.bill(auth.businessId, id, transaction);

      if (bill.status !== 'posted') throw new ConflictException({ message: 'Bill is already cancelled', details: { code: 'INVALID_DOCUMENT_STATUS' } });

      await this.sales.assertDayOpen(auth.businessId, bill.location_master_id, bill.business_date, transaction);

      const [returns] = await this.sequelize.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM salesmgmt.sales_return_register WHERE business_id = $1 AND sales_register_id = $2 AND status <> 'cancelled'`,
        { bind: [auth.businessId, id], type: QueryTypes.SELECT, transaction },
      );

      if (returns.n) throw new ConflictException({ message: 'Cancel the returns against this bill first', details: { code: 'DOCUMENT_HAS_DEPENDENTS' } });

      let result: StockWarning[] = [];

      if (bill.stock_posted) {
        ({ warnings: result } = await this.posting.reverseDocument(
          { businessId: auth.businessId, actorId: auth.actorId, movementDate: todayIst(), sourceDocType: 'sales_register', sourceDocId: id },
          transaction,
        ));
      }

      await this.sequelize.query(
        `UPDATE salesmgmt.credit_note cn SET balance = cn.balance + m.mop_id_amount, status = 'open', updated_at = now()
           FROM salesmgmt.sales_register_mop m
          WHERE m.business_id = $1 AND m.sales_register_id = $2 AND m.credit_note_id IS NOT NULL AND cn.business_id = m.business_id AND cn.id = m.credit_note_id`,
        { bind: [auth.businessId, id], transaction },
      );
      await this.sequelize.query(
        `UPDATE salesmgmt.sales_agent_commission SET status = 'cancelled', updated_at = now() WHERE business_id = $1 AND sales_register_id = $2 AND status = 'accrued'`,
        { bind: [auth.businessId, id], transaction },
      );
      await this.loyalty.reverseForBill(auth, id, transaction);

      if (bill.source_doc_type && bill.source_doc_id) {
        const source = SALES_SOURCE_TABLE[bill.source_doc_type];

        await this.sequelize.query(
          `UPDATE salesmgmt.${source.table} SET converted_doc_type = NULL, converted_doc_id = NULL, updated_at = now() WHERE business_id = $1 AND id = $2`,
          { bind: [auth.businessId, bill.source_doc_id], transaction },
        );
        if (bill.source_doc_type === 'sales_order') {
          await this.sequelize.query(
            `UPDATE inventorymgmt.stock_reservation SET status = 'active', fulfilled_qty = 0, updated_at = now()
              WHERE business_id = $1 AND source_doc_type = 'sales_order' AND source_doc_id = $2 AND status = 'fulfilled'`,
            { bind: [auth.businessId, bill.source_doc_id], transaction },
          );
        }
      }

      await bill.update(
        { status: 'cancelled', cancelled_at: new Date(), cancelled_by: auth.actorId, cancel_reason: dto.cancel_reason, updated_by: auth.actorId },
        { transaction },
      );

      return result;
    });

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  // ---------------------------------------------------------------- internals

  private async bill(businessId: string, id: string, transaction?: Transaction) {
    const bill = await this.bills.findOne({ where: { business_id: businessId, id }, transaction, lock: transaction?.LOCK.UPDATE });

    if (!bill) throw new NotFoundException({ message: 'Sales bill not found', details: { code: 'SALES_BILL_NOT_FOUND' } });

    return bill;
  }

  private async createInTransaction(auth: BusinessAuthUser, dto: CreateSalesBillDto, transaction: Transaction) {
    const settings = await this.sales.settings(auth.businessId, transaction);
    const location = await this.context.location(auth.businessId, dto.location_master_id, transaction);
    const date = dto.business_date ?? todayIst();
    const year = await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date, transaction);

    await this.sales.assertDayOpen(auth.businessId, location.id, date, transaction);

    let shiftId: string | null = null;

    if (dto.counter_master_id) {
      if (settings.require_open_shift) shiftId = (await this.sales.openShift(auth.businessId, dto.counter_master_id, location.id, transaction)).id;
    } else if (settings.require_open_shift) {
      throw new BadRequestException({ message: 'counter_master_id is required (an open shift is required to bill)', details: { code: 'COUNTER_REQUIRED' } });
    }

    // Source document (order / challan / proforma / quotation) being billed.
    let source: { id: string; customer_master_id: string | null; stock_posted: boolean; type: string } | null = null;
    const sourceLines = new Map<string, { item_master_id: string; item_child_barcode_id: string | null; item_qty: string; item_sale_rate: string; discount_pct: string }>();

    if (dto.source_doc_type && dto.source_doc_id) {
      const meta = SALES_SOURCE_TABLE[dto.source_doc_type];
      const [row] = await this.sequelize.query<{ id: string; status: string; customer_master_id: string | null; stock_posted: boolean; converted_doc_id: string | null; location_master_id: string }>(
        `SELECT id, status, customer_master_id, stock_posted, converted_doc_id, location_master_id FROM salesmgmt.${meta.table} WHERE business_id = $1 AND id = $2 FOR UPDATE`,
        { bind: [auth.businessId, dto.source_doc_id], type: QueryTypes.SELECT, transaction },
      );

      if (!row) throw new BadRequestException({ message: `${meta.label} not found`, details: { code: 'LINKED_DOCUMENT_NOT_FOUND' } });
      if (row.status !== 'posted') throw new BadRequestException({ message: `${meta.label} must be posted before billing`, details: { code: 'LINKED_DOCUMENT_NOT_POSTED' } });
      if (row.converted_doc_id) throw new ConflictException({ message: `${meta.label} is already converted`, details: { code: 'ALREADY_CONVERTED' } });
      if (row.location_master_id !== location.id) throw new BadRequestException({ message: `${meta.label} belongs to another location`, details: { code: 'LOCATION_MISMATCH' } });

      source = { ...row, type: dto.source_doc_type };

      const lines = await this.sequelize.query<{ id: string; item_master_id: string; item_child_barcode_id: string | null; item_qty: string; item_sale_rate: string; discount_pct: string }>(
        `SELECT id, item_master_id, item_child_barcode_id, item_qty, item_sale_rate, discount_pct FROM salesmgmt.${meta.table}_details WHERE business_id = $1 AND ${meta.table}_id = $2`,
        { bind: [auth.businessId, row.id], type: QueryTypes.SELECT, transaction },
      );

      for (const l of lines) sourceLines.set(l.id, l);
    }

    const customerId = dto.customer_master_id ?? source?.customer_master_id ?? null;
    const customer: CustomerRow | null = customerId ? await this.sales.customer(auth.businessId, customerId, transaction) : null;
    const interState = this.sales.interState(location, customer);
    const challanStock = source?.type === 'sales_delivery_challan' && source.stock_posted;

    const requests: SalesLineRequest[] = dto.lines.map((l, i) => {
      if (!l.source_line_id) {
        if (challanStock) throw new BadRequestException({ message: `Line ${i + 1}: lines of a billed delivery challan must reference its lines`, details: { code: 'SOURCE_LINE_REQUIRED' } });

        return l;
      }

      const s = sourceLines.get(l.source_line_id);

      if (!s) throw new BadRequestException({ message: `Line ${i + 1}: source line does not belong to the linked document`, details: { code: 'SOURCE_LINE_MISMATCH' } });

      return {
        ...l,
        item_master_id: l.item_master_id ?? s.item_master_id,
        item_child_barcode_id: l.item_child_barcode_id ?? (challanStock ? (s.item_child_barcode_id ?? undefined) : undefined),
        item_sale_rate: l.item_sale_rate ?? s.item_sale_rate,
        discount_pct: l.discount_pct ?? (l.discount_amount ? undefined : s.discount_pct),
      };
    });

    const built = await this.sales.buildLines(requests, {
      auth,
      transaction,
      location,
      settings,
      interState,
      inclusive: settings.price_includes_tax,
      allocateLots: !challanStock,
    });

    let totals: SalesTotals;

    try {
      totals = computeSalesTotals(built.map((b) => b.tax), dto, settings.round_off_to);
    } catch (error) {
      throw new BadRequestException({ message: (error as Error).message, details: { code: 'INVALID_AMOUNT' } });
    }

    const lineTotal = built.reduce((acc, b) => acc.plus(b.tax.item_row_total), new Decimal(0));

    if (lineTotal.gt(0) && D(totals.other_discounts).div(lineTotal).times(100).gt(settings.max_bill_discount_pct)) {
      await this.permissions.assert(auth, 'salesmgmt.discount.override', `Bill discount is above the ${D(settings.max_bill_discount_pct).toFixed(2)}% limit`, transaction);
    }

    const total = D(totals.total_amount);
    const plan = await this.planPayments(auth, dto.payments ?? [], total, customer?.id ?? null, shiftId, false, transaction);
    const paid = Decimal.min(plan.paid, total);
    const balance = total.minus(paid);

    if (balance.gt(0)) {
      if (!customer) throw new BadRequestException({ message: `Payment is short by ${money(balance)}; select a credit customer`, details: { code: 'PAYMENT_SHORT', balance: money(balance) } });
      if (!settings.allow_credit_sales || !customer.customer_allow_credit) {
        throw new BadRequestException({ message: `${customer.customer_name} is not allowed credit`, details: { code: 'CREDIT_NOT_ALLOWED', balance: money(balance) } });
      }
      if (customer.customer_credit_limit) {
        const [{ outstanding }] = await this.sequelize.query<{ outstanding: string }>(
          `SELECT COALESCE(sum(balance_due), 0) AS outstanding FROM salesmgmt.sales_register WHERE business_id = $1 AND customer_master_id = $2 AND status = 'posted'`,
          { bind: [auth.businessId, customer.id], type: QueryTypes.SELECT, transaction },
        );

        if (D(outstanding).plus(balance).gt(customer.customer_credit_limit)) {
          throw new BadRequestException({
            message: `Credit limit ${money(customer.customer_credit_limit)} exceeded (outstanding ${money(outstanding)})`,
            details: { code: 'CREDIT_LIMIT_EXCEEDED', outstanding: money(outstanding) },
          });
        }
      }
    }

    const code = await nextBusinessCode(this.sequelize, transaction, 'salesmgmt.sales_register', 'sales_register_code', auth.businessId);
    const billNum = await nextDocNo(this.sequelize, transaction, 'salesmgmt.sales_register', auth.businessId, year.id, settings.bill_number_prefix, year.fy_label);
    const [business] = await this.sequelize.query<{ offline_stock_policy: string }>('SELECT offline_stock_policy FROM mastercreations.business_master WHERE id = $1', {
      bind: [auth.businessId],
      type: QueryTypes.SELECT,
      transaction,
    });
    const offline = !!dto.offline_created_at;

    const bill = await this.bills.create(
      {
        business_id: auth.businessId,
        sales_register_code: code,
        location_master_id: location.id,
        counter_master_id: dto.counter_master_id ?? null,
        cashier_shift_id: shiftId,
        financial_year_id: year.id,
        financial_year: year.fy_label,
        sales_type_id: dto.sales_type_id ?? (await this.sales.defaultSalesType(auth.businessId, transaction)),
        bill_num: billNum,
        customer_master_id: customer?.id ?? null,
        customer_name: customer?.customer_name ?? dto.customer_name ?? null,
        customer_phone: customer?.customer_phone ?? (dto.customer_phone ? toE164(dto.customer_phone) : null),
        customer_gstin: customer?.customer_gstin ?? null,
        place_of_supply: interState ? customer!.customer_state_code : location.state_code,
        is_inter_state: interState,
        sale_date_time: offline ? new Date(dto.offline_created_at!) : new Date(),
        business_date: date,
        sales_agent_master_id: dto.sales_agent_master_id ?? null,
        price_includes_tax: settings.price_includes_tax,
        ...totals,
        paid_amount: money(paid),
        balance_due: money(balance),
        change_returned: money(plan.change),
        payment_status: balance.lte(0) ? 'paid' : paid.gt(0) ? 'partial' : 'unpaid',
        source_doc_type: source?.type ?? null,
        source_doc_id: source?.id ?? null,
        client_bill_uuid: dto.client_bill_uuid ?? null,
        offline_created_at: offline ? new Date(dto.offline_created_at!) : null,
        comments: dto.comments ?? null,
        status: 'posted',
        created_by: auth.actorId,
      },
      { transaction },
    );

    const lineModels = await this.lines.bulkCreate(
      built.map((b) => ({ ...b.row, business_id: auth.businessId, sales_register_id: bill.id })),
      { transaction },
    );

    await this.applyPayments(auth, bill.id, plan, transaction);

    // Stock out of the lots (lines of a delivery challan that already moved stock are skipped).
    const movements: StockMovementInput[] = [];

    lineModels.forEach((line, i) => {
      if (!built[i].is_stock_tracked || !line.item_child_barcode_id || challanStock) return;
      movements.push({
        location_master_id: location.id,
        item_master_id: line.item_master_id,
        item_child_barcode_id: line.item_child_barcode_id,
        qty: D(line.item_qty!).neg().toString(),
        movement_type: 'sale',
        source_line_id: line.id,
        serial_numbers: built[i].serial_numbers,
      });
    });

    // Bundles ("Hybrid Items") leave stock as their components, FEFO.
    if (!challanStock) {
      for (const [i, line] of lineModels.entries()) {
        if (!built[i].is_bundle) continue;
        movements.push(...(await this.posting.explodeBundleOut(auth.businessId, location.id, line.item_master_id, line.item_qty!, 'sale', line.id, transaction)));
      }
    }

    const posted = await this.posting.post(
      {
        businessId: auth.businessId,
        actorId: auth.actorId,
        movementDate: date,
        sourceDocType: 'sales_register',
        sourceDocId: bill.id,
        allowNegative: offline && business?.offline_stock_policy === 'allow_and_flag',
      },
      movements,
      transaction,
    );

    await bill.update(
      { stock_posted: posted.movements.some((m) => m.item_child_barcode_id), sync_flagged: offline && posted.warnings.length > 0 },
      { transaction },
    );

    if (dto.sales_agent_master_id) await this.accrueCommission(auth, bill, totals, transaction);

    // Loyalty points on the value not paid with points.
    await this.loyalty.earnForBill(
      auth,
      { id: bill.id, customerId: customer?.id ?? null, businessDate: date, eligibleAmount: total.minus(plan.loyalty?.amount ?? 0) },
      transaction,
    );

    if (source) {
      const meta = SALES_SOURCE_TABLE[source.type];

      await this.sequelize.query(
        `UPDATE salesmgmt.${meta.table} SET converted_doc_type = 'sales_register', converted_doc_id = $3, updated_at = now() WHERE business_id = $1 AND id = $2`,
        { bind: [auth.businessId, source.id, bill.id], transaction },
      );
      if (source.type === 'sales_order') {
        await this.sequelize.query(
          `UPDATE inventorymgmt.stock_reservation SET status = 'fulfilled', fulfilled_qty = reserved_qty, updated_at = now()
            WHERE business_id = $1 AND source_doc_type = 'sales_order' AND source_doc_id = $2 AND status = 'active'`,
          { bind: [auth.businessId, source.id], transaction },
        );
      }
    }

    if (dto.pending_bill_ref) {
      await this.sequelize.query('DELETE FROM salesmgmt.sales_bill_pending WHERE business_id = $1 AND pending_bill_ref = $2', {
        bind: [auth.businessId, dto.pending_bill_ref],
        transaction,
      });
    }

    return { id: bill.id, change: money(plan.change), warnings: posted.warnings };
  }

  /** Validates payments: credit-note balances, change only from cash, no overpayment by card/UPI. */
  private async planPayments(
    auth: BusinessAuthUser,
    payments: SalesPaymentDto[],
    due: Decimal,
    customerId: string | null,
    shiftId: string | null,
    collection: boolean,
    transaction: Transaction,
  ): Promise<PaymentPlan> {
    const rows: Record<string, unknown>[] = [];
    const creditNotes: PaymentPlan['creditNotes'] = [];
    let loyalty: LoyaltyRedemption | null = null;
    let paid = new Decimal(0);
    let cash = new Decimal(0);

    for (const p of payments) {
      const amount = D(p.amount);

      if (amount.lte(0)) throw new BadRequestException({ message: 'Payment amounts must be positive', details: { code: 'INVALID_AMOUNT' } });

      const mop = await this.sales.modeOfPayment(auth.businessId, p.mode_of_payment_id, transaction);

      if (mop.mop_type === 'credit') continue; // on account: left as balance due

      if (mop.mop_type === 'credit_note') {
        if (!p.credit_note_id) throw new BadRequestException({ message: 'credit_note_id is required for credit note payments', details: { code: 'CREDIT_NOTE_REQUIRED' } });

        const [note] = await this.sequelize.query<{ id: string; balance: string; status: string; valid_until: string | null; customer_master_id: string | null; credit_note_no: string }>(
          'SELECT id, balance, status, valid_until, customer_master_id, credit_note_no FROM salesmgmt.credit_note WHERE business_id = $1 AND id = $2 FOR UPDATE',
          { bind: [auth.businessId, p.credit_note_id], type: QueryTypes.SELECT, transaction },
        );

        if (!note) throw new BadRequestException({ message: 'Credit note not found', details: { code: 'CREDIT_NOTE_NOT_FOUND' } });
        if (note.status !== 'open') throw new ConflictException({ message: `Credit note ${note.credit_note_no} is ${note.status}`, details: { code: 'CREDIT_NOTE_NOT_OPEN' } });
        if (note.valid_until && note.valid_until < todayIst()) throw new ConflictException({ message: `Credit note ${note.credit_note_no} has expired`, details: { code: 'CREDIT_NOTE_EXPIRED' } });
        if (note.customer_master_id && note.customer_master_id !== customerId) {
          throw new BadRequestException({ message: 'Credit note belongs to another customer', details: { code: 'CREDIT_NOTE_CUSTOMER_MISMATCH' } });
        }
        if (amount.gt(note.balance)) throw new BadRequestException({ message: `Credit note balance is ${money(note.balance)}`, details: { code: 'CREDIT_NOTE_BALANCE' } });

        creditNotes.push({ id: note.id, amount });
      }
      if (mop.mop_type === 'loyalty_points') {
        if (loyalty) throw new BadRequestException({ message: 'Use one Loyalty Points payment per bill', details: { code: 'LOYALTY_DUPLICATE' } });
        loyalty = await this.loyalty.planRedeem(auth.businessId, customerId, amount, transaction);
      }
      if (mop.mop_type === 'cash') cash = cash.plus(amount);

      paid = paid.plus(amount);
      rows.push({
        mode_of_payment_id: mop.id,
        mop_account_id: mop.mop_account_id,
        mop_id_amount: amount,
        mop_amount_reference_no: p.reference_no ?? null,
        credit_note_id: p.credit_note_id ?? null,
        cashier_shift_id: shiftId,
        is_collection: collection,
        mop_type: mop.mop_type,
      });
    }

    const over = paid.minus(due);
    let change = new Decimal(0);

    if (over.gt(0)) {
      if (over.gt(cash)) throw new BadRequestException({ message: `Overpaid by ${money(over)}; only cash can be given back as change`, details: { code: 'OVERPAID' } });
      change = over;

      // The cash row keeps only what was applied to the bill.
      let left = change;

      for (const row of rows.filter((r) => r.mop_type === 'cash').reverse()) {
        const take = Decimal.min(left, row.mop_id_amount as Decimal);

        row.mop_id_amount = (row.mop_id_amount as Decimal).minus(take);
        left = left.minus(take);
      }
    }

    return { rows: rows.filter((r) => (r.mop_id_amount as Decimal).gt(0)), paid, change, creditNotes, loyalty };
  }

  private async applyPayments(auth: BusinessAuthUser, billId: string, plan: PaymentPlan, transaction: Transaction) {
    for (const row of plan.rows) {
      const { mop_type: _t, ...values } = row;

      await this.mops.create(
        { ...values, mop_id_amount: money(values.mop_id_amount as Decimal), business_id: auth.businessId, sales_register_id: billId, created_by: auth.actorId },
        { transaction },
      );
    }
    for (const note of plan.creditNotes) {
      await this.sequelize.query(
        `UPDATE salesmgmt.credit_note SET balance = balance - $3, status = CASE WHEN balance - $3 <= 0 THEN 'redeemed' ELSE 'open' END, updated_at = now()
          WHERE business_id = $1 AND id = $2`,
        { bind: [auth.businessId, note.id, money(note.amount)], transaction },
      );
    }
    if (plan.loyalty) await this.loyalty.redeem(auth, plan.loyalty, billId, transaction);
  }

  private async accrueCommission(auth: BusinessAuthUser, bill: SalesRegisterModel, totals: SalesTotals, transaction: Transaction) {
    const [agent] = await this.sequelize.query<{ id: string; commission_pct: string; commission_basis: string; is_active: boolean }>(
      'SELECT id, commission_pct, commission_basis, is_active FROM salesmgmt.sales_agent_master WHERE business_id = $1 AND id = $2',
      { bind: [auth.businessId, bill.sales_agent_master_id], type: QueryTypes.SELECT, transaction },
    );

    if (!agent?.is_active) throw new BadRequestException({ message: 'Sales agent not found or inactive', details: { code: 'SALES_AGENT_INVALID' } });

    const base = agent.commission_basis === 'net' ? totals.total_amount : totals.taxable_amount;

    await this.sequelize.query(
      `INSERT INTO salesmgmt.sales_agent_commission (business_id, sales_agent_master_id, sales_register_id, business_date, commission_base, commission_pct, commission_amount)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      { bind: [auth.businessId, agent.id, bill.id, bill.business_date, base, agent.commission_pct, money(D(base).times(agent.commission_pct).div(100))], transaction },
    );
  }
}
