import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ActorPermissionService } from '../../../common/auth/actor-permission.service';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { nextDocNo, salesDocYear } from '../../../common/utils/doc-number.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, money, qty } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { parseGstinOrUin } from '../../../common/utils/gst.util';
import { toE164 } from '../../../common/utils/phone.util';
import { LoyaltyRedemption } from '../../customermgmt/customer-loyalty/customer-loyalty.interface';
import { CustomerLoyaltyService } from '../../customermgmt/customer-loyalty/customer-loyalty.service';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { PostingLocation, PostingYear } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockMovementInput, StockWarning } from '../../inventorymgmt/stock-register/stock-register.interface';
import { SalesPaymentDto, SalesRegisterQueryDto } from '../sales-document/sales-document.dto';
import { SalesAdvanceService } from '../sales-document/sales-advance.service';
import { BuiltLine, CustomerRow, SalesContextService, SalesLineRequest, SalesSettingRow } from '../sales-document/sales-context.service';
import { orderLineFulfilmentSql } from '../sales-document/order-fulfilment.util';
import { addLineDiscount, lineNet, PricedRow } from '../sales-document/sales-pricing.util';
import { allocate, applyItemSchemes, bestBillScheme, couponDiscount, SchemeLine, SchemeRule } from '../sales-scheme/sales-scheme.engine';
import { pricingMoment, SalesSchemeService } from '../sales-scheme/sales-scheme.service';
import { computeSalesTotals, SalesTotals } from '../sales-document/sales-tax.util';
import {
  CollectPaymentDto,
  CreateSalesBillDto,
  ProductSearchQueryDto,
  SyncSalesBillsDto,
  SyncStatusQueryDto,
  UpdateEinvoiceDto,
  UpdateStatusControlDto,
} from './sales-register.dto';
import { SalesRegisterDetailsModel, SalesRegisterModel, SalesRegisterMopModel, SalesRegisterStatusControlModel } from './sales-register.model';
import { inRolledBackTransaction } from '../../../common/utils/transaction.util';

/** Source document tables a bill can be made from. */
export const SALES_SOURCE_TABLE: Record<string, { table: string; label: string }> = {
  sales_quotation: { table: 'sales_quotation_register', label: 'Quotation' },
  sales_order: { table: 'sales_order_register', label: 'Sales order' },
  sales_proforma: { table: 'sales_proforma_register', label: 'Proforma invoice' },
  sales_delivery_challan: { table: 'sales_delivery_challan_register', label: 'Delivery challan' },
};

interface ItemFacts {
  id: string;
  item_name: string;
  item_print_name: string | null;
  item_category_id: string | null;
  item_group_id: string | null;
  item_sub_group_id: string | null;
  item_brand_id: string | null;
  item_hsn: string | null;
  item_unit_name: string | null;
}

/** A scheme applied to the cart ("Promo applied: Buy 2 @ ₹50"). */
export interface Promotion {
  sales_scheme_id: string;
  scheme_name: string;
  label: string;
  level: 'item' | 'bill';
  amount: string;
  line_nos: number[];
}

interface PricedBill {
  settings: SalesSettingRow;
  location: PostingLocation;
  year: PostingYear;
  date: string;
  shiftId: string | null;
  source: { id: string; customer_master_id: string | null; stock_posted: boolean; type: string } | null;
  customer: CustomerRow | null;
  buyerGstin: string | null;
  buyerState: string | null;
  interState: boolean;
  challanStock: boolean;
  built: BuiltLine[];
  totals: SalesTotals;
  schemeDiscountTotal: string;
  promotions: Promotion[];
  /** Units given free per line index ("Free Promotional Qty"). */
  freeQty: Map<number, string>;
  coupon: { id: string; coupon_code: string; amount: string } | null;
  /** Preview only: what would stop the save (no open shift, coupon not valid…). */
  blockers: { code: string; message: string }[];
  factOf: Map<string, ItemFacts>;
  lotOf: Map<string, { id: string; batch_no: string | null; expiry_date: string | null }>;
}

/** Order advances a bill consumes ("Advance Recd" on the sales order), oldest first. */
interface AdvancePlan {
  rows: { id: string; receipt_no: string; mode_of_payment_id: string; mop_account_id: string | null; amount: Decimal }[];
  total: Decimal;
}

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
    private readonly schemes: SalesSchemeService,
    private readonly sequelize: Sequelize,
    private readonly advances: SalesAdvanceService,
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
        `SELECT d.*, im.item_name, im.item_print_name, h.item_hsn, u.item_unit_name, c.batch_no, c.expiry_date
           FROM salesmgmt.sales_register_details d
           JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
           LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
           LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
           LEFT JOIN inventorymgmt.item_child_barcode c ON c.business_id = d.business_id AND c.id = d.item_child_barcode_id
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

  /**
   * POS product search ("Search Brand, Item Name, HSN…"): name / print name / alias, brand, HSN code (prefix),
   * barcode, lot barcode, product code or PLU; with HSN, GST, unit, brand, on-hand and lots (FEFO) at the location.
   */
  productSearch(businessId: string, q: ProductSearchQueryDto) {
    return this.sequelize.query(
      `SELECT * FROM (
       SELECT im.id AS item_master_id, im.item_name, im.item_print_name, im.item_master_product_code, im.item_plu_code, im.item_size, im.item_default_mrp, im.item_default_sales_rate,
              b.item_brand_name, h.item_hsn, t.item_tax_rate AS gst_rate, u.item_unit_name, u.item_unit_quantity_type,
              (SELECT bc.item_barcode FROM inventorymgmt.item_barcode bc WHERE bc.business_id = im.business_id AND bc.item_master_id = im.id ORDER BY bc.is_primary DESC LIMIT 1) AS item_barcode,
              COALESCE((SELECT sum(r.item_qty) FROM inventorymgmt.stock_register r WHERE r.business_id = im.business_id AND r.item_master_id = im.id AND r.location_master_id = $2), 0) AS on_hand,
              (SELECT json_agg(json_build_object('item_child_barcode_id', c.id, 'item_child_barcode', c.item_child_barcode, 'batch_no', c.batch_no, 'item_qty', r.item_qty,
                       'item_child_mrp', c.item_child_mrp, 'item_child_sales_rate', c.item_child_sales_rate, 'expiry_date', c.expiry_date) ORDER BY c.expiry_date NULLS LAST, c.created_at)
                 FROM inventorymgmt.stock_register r JOIN inventorymgmt.item_child_barcode c ON c.business_id = r.business_id AND c.id = r.item_child_barcode_id
                WHERE r.business_id = im.business_id AND r.item_master_id = im.id AND r.location_master_id = $2 AND r.item_qty > 0) AS lots
         FROM inventorymgmt.item_master im
         LEFT JOIN inventorymgmt.item_brand b ON b.business_id = im.business_id AND b.id = im.item_brand_id
         LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
         LEFT JOIN inventorymgmt.item_tax_master t ON t.business_id = im.business_id AND t.id = im.item_tax_master_id
         LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
        WHERE im.business_id = $1 AND im.is_active AND (
              im.item_name ILIKE $3 OR im.item_print_name ILIKE $3 OR im.item_alias ILIKE $3 OR b.item_brand_name ILIKE $3
              OR im.item_master_product_code = $4 OR (ltrim(im.item_plu_code, '0') = ltrim($4, '0') AND $4 ~ '^[0-9]+$') OR (h.item_hsn LIKE $5 AND $4 ~ '^[0-9]{4,8}$')
              OR EXISTS (SELECT 1 FROM inventorymgmt.item_barcode bc WHERE bc.business_id = im.business_id AND bc.item_master_id = im.id AND bc.item_barcode = $4)
              OR EXISTS (SELECT 1 FROM inventorymgmt.item_child_barcode c WHERE c.business_id = im.business_id AND c.item_master_id = im.id AND c.item_child_barcode = $4))
       ) x
        ORDER BY (x.item_master_product_code = $4 OR x.item_plu_code IS NOT DISTINCT FROM $4) DESC, (x.on_hand > 0) DESC, x.item_name LIMIT 25`,
      { bind: [businessId, q.location_master_id, `%${q.q}%`, q.q.trim(), `${q.q.trim()}%`], type: QueryTypes.SELECT },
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

  /**
   * Live cart ("Settlement & Pay" panel): prices the cart exactly as save would (lots FEFO, schemes, coupon,
   * bill discount before GST, rounding) and returns lines, GST slab split, savings, applied promotions and the
   * tender (change due / balance). Nothing is written: the work runs in a transaction that is rolled back.
   * What would block the save (no open shift, coupon not valid, payment short) comes back in `blockers`.
   */
  async preview(auth: BusinessAuthUser, dto: CreateSalesBillDto) {
    return inRolledBackTransaction(this.sequelize, async (transaction) => {
      const p = await this.price(auth, dto, transaction, 'preview');
      const total = D(p.totals.total_amount);
      const blockers = [...p.blockers];
      const advance = await this.planAdvances(auth.businessId, p.source, p.customer?.id ?? null, total, transaction);
      let tendered = advance.total;
      let change = new Decimal(0);
      let loyaltyPaid = new Decimal(0);

      if (dto.payments?.length) {
        try {
          const plan = await this.planPayments(auth, dto.payments, total.minus(advance.total), p.customer?.id ?? null, p.shiftId, false, transaction);

          tendered = plan.paid.plus(advance.total);
          change = plan.change;
          loyaltyPaid = D(plan.loyalty?.amount ?? 0);
        } catch (error) {
          const e = error as { message?: string; response?: { details?: { code?: string } } };

          blockers.push({ code: e.response?.details?.code ?? 'PAYMENT_INVALID', message: e.message ?? String(error) });
        }
      }

      const paid = Decimal.min(tendered, total);
      const balance = total.minus(paid);
      // "Customer … to credit loyalty points": balance and what this bill would earn (same rule as on save).
      const loyalty = p.customer ? await this.loyalty.estimateEarn(auth.businessId, p.customer.id, p.date, total.minus(loyaltyPaid), transaction) : null;
      const freeTotal = [...p.freeQty.values()].reduce((acc, q) => acc.plus(q), new Decimal(0));
      const unitTotal = p.built.reduce((acc, b) => acc.plus(b.row.item_qty as string), new Decimal(0));

      if (dto.payments?.length && balance.gt(0)) {
        if (!p.customer) blockers.push({ code: 'PAYMENT_SHORT', message: `Payment is short by ${money(balance)}; select a credit customer` });
        else if (!p.settings.allow_credit_sales || !p.customer.customer_allow_credit) blockers.push({ code: 'CREDIT_NOT_ALLOWED', message: `${p.customer.customer_name} is not allowed credit` });
      }

      const slabs = new Map<string, { gst_rate: string; taxable_value: Decimal; cgst_amount: Decimal; sgst_amount: Decimal; igst_amount: Decimal; cess_amount: Decimal; total: Decimal }>();

      for (const b of p.built) {
        const key = D(b.row.item_gst_rate as string).toFixed(2);
        const slab = slabs.get(key) ?? { gst_rate: key, taxable_value: new Decimal(0), cgst_amount: new Decimal(0), sgst_amount: new Decimal(0), igst_amount: new Decimal(0), cess_amount: new Decimal(0), total: new Decimal(0) };

        slab.taxable_value = slab.taxable_value.plus(b.tax.taxable_value);
        slab.cgst_amount = slab.cgst_amount.plus(b.tax.cgst_amount);
        slab.sgst_amount = slab.sgst_amount.plus(b.tax.sgst_amount);
        slab.igst_amount = slab.igst_amount.plus(b.tax.igst_amount);
        slab.cess_amount = slab.cess_amount.plus(b.tax.cess_amount);
        slab.total = slab.total.plus(b.tax.item_row_total);
        slabs.set(key, slab);
      }

      return {
        location_master_id: p.location.id,
        business_date: p.date,
        customer: p.customer
          ? { customer_master_id: p.customer.id, customer_name: p.customer.customer_name, customer_tier: p.customer.customer_tier ?? null, customer_allow_credit: p.customer.customer_allow_credit }
          : null,
        buyer_gstin: p.buyerGstin,
        place_of_supply: p.interState ? p.buyerState : p.location.state_code,
        is_inter_state: p.interState,
        price_includes_tax: p.settings.price_includes_tax,
        lines: p.built.map((b, i) => {
          const f = p.factOf.get(b.row.item_master_id as string);
          const lot = b.row.item_child_barcode_id ? p.lotOf.get(b.row.item_child_barcode_id as string) : undefined;

          return {
            ...b.row,
            item_name: f?.item_name ?? null,
            item_print_name: f?.item_print_name ?? null,
            item_hsn: f?.item_hsn ?? null,
            item_unit_name: f?.item_unit_name ?? null,
            batch_no: lot?.batch_no ?? null,
            expiry_date: lot?.expiry_date ?? null,
            free_qty: qty(p.freeQty.get(i) ?? 0),
          };
        }),
        totals: { ...p.totals, scheme_discount_total: p.schemeDiscountTotal, coupon_discount: p.coupon?.amount ?? '0.00', savings: money(D(p.totals.discount_total).plus(p.totals.other_discounts)) },
        gst_slabs: [...slabs.values()].sort((a, b) => D(a.gst_rate).comparedTo(b.gst_rate)).map((s) => ({
          gst_rate: s.gst_rate,
          taxable_value: money(s.taxable_value),
          cgst_amount: money(s.cgst_amount),
          sgst_amount: money(s.sgst_amount),
          igst_amount: money(s.igst_amount),
          cess_amount: money(s.cess_amount),
          total: money(s.total),
        })),
        promotions: p.promotions,
        coupon: p.coupon,
        /** Order advances this bill will adjust automatically (no payment row to send for them). */
        advance_adjusted: money(advance.total),
        advances: advance.rows.map((a) => ({ sales_order_advance_id: a.id, receipt_no: a.receipt_no, amount: money(a.amount) })),
        payable_after_advance: money(total.minus(advance.total)),
        item_count: p.built.length,
        unit_count: qty(unitTotal),
        /** "Free Promotional Qty" / "Total Billed Units": free units are inside unit_count. */
        free_qty: qty(freeTotal),
        billed_qty: qty(unitTotal.minus(freeTotal)),
        loyalty: loyalty
          ? { enabled: true, balance_points: loyalty.balance, earn_points: loyalty.points, birthday_bonus: loyalty.birthday, multiplier: loyalty.multiplier }
          : { enabled: false, balance_points: null, earn_points: 0, birthday_bonus: false, multiplier: '1' },
        tender: { tendered: money(tendered), paid: money(paid), balance_due: money(balance), change_due: money(change) },
        can_save: blockers.length === 0,
        blockers,
      };
    });
  }

  /** Record e-invoice (IRN / ack / signed QR) and e-way bill details from the IRP, until a GSP is connected. */
  async updateEinvoice(auth: BusinessAuthUser, id: string, dto: UpdateEinvoiceDto) {
    await this.sequelize.transaction(async (transaction) => {
      const bill = await this.bill(auth.businessId, id, transaction);

      if (bill.status !== 'posted' && dto.einvoice_status !== 'cancelled') {
        throw new ConflictException({ message: 'Bill is cancelled', details: { code: 'INVALID_DOCUMENT_STATUS' } });
      }

      const status = dto.einvoice_status ?? (dto.irn ? 'generated' : bill.einvoice_status);

      if (status === 'generated' && !(dto.irn ?? bill.irn)) throw new BadRequestException({ message: 'irn is required for a generated e-invoice', details: { code: 'IRN_REQUIRED', field: 'irn' } });

      await bill.update(
        {
          einvoice_status: status,
          ...(dto.irn !== undefined ? { irn: dto.irn.toLowerCase() } : {}),
          ...(dto.irn_ack_no !== undefined ? { irn_ack_no: dto.irn_ack_no } : {}),
          ...(dto.irn_ack_date !== undefined ? { irn_ack_date: new Date(dto.irn_ack_date) } : {}),
          ...(dto.signed_qr_code !== undefined ? { signed_qr_code: dto.signed_qr_code } : {}),
          ...(dto.eway_bill_no !== undefined ? { eway_bill_no: dto.eway_bill_no } : {}),
          ...(dto.eway_bill_date !== undefined ? { eway_bill_date: new Date(dto.eway_bill_date) } : {}),
          updated_by: auth.actorId,
        },
        { transaction },
      );
    });

    return this.getDetail(auth.businessId, id);
  }

  async collectPayment(auth: BusinessAuthUser, id: string, dto: CollectPaymentDto) {
    await this.sequelize.transaction((transaction) => this.collectPaymentInTransaction(auth, id, dto, transaction));

    return this.getDetail(auth.businessId, id);
  }

  /** Collection against a credit / part-paid bill inside the caller's transaction (a return's Khata adjustment uses this). */
  async collectPaymentInTransaction(auth: BusinessAuthUser, id: string, dto: CollectPaymentDto, transaction: Transaction): Promise<void> {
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
      if (bill.einvoice_status === 'generated') {
        throw new ConflictException({
          message: 'This bill has an active IRN: cancel it at the IRP first (POST /einvoice/sales-registers/:id/cancel, within 24 hours)',
          details: { code: 'IRN_ACTIVE', irn: bill.irn },
        });
      }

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

      await bill.update(
        { status: 'cancelled', cancelled_at: new Date(), cancelled_by: auth.actorId, cancel_reason: dto.cancel_reason, updated_by: auth.actorId },
        { transaction },
      );

      if (bill.source_doc_type && bill.source_doc_id) {
        const source = SALES_SOURCE_TABLE[bill.source_doc_type];

        // The source points at its latest bill still posted (an order billed in parts), or at nothing.
        await this.sequelize.query(
          `UPDATE salesmgmt.${source.table} h
              SET converted_doc_type = CASE WHEN b.id IS NULL THEN NULL ELSE 'sales_register' END, converted_doc_id = b.id, updated_at = now()
             FROM (SELECT (SELECT s.id FROM salesmgmt.sales_register s
                            WHERE s.business_id = $1 AND s.source_doc_type = $3 AND s.source_doc_id = $2 AND s.status = 'posted' AND s.id <> $4
                            ORDER BY s.created_at DESC LIMIT 1) AS id) b
            WHERE h.business_id = $1 AND h.id = $2`,
          { bind: [auth.businessId, bill.source_doc_id, bill.source_doc_type, id], transaction },
        );
        // Goods go back to the order — unless a delivery challan (still posted) delivered them.
        if (bill.source_doc_type !== 'sales_delivery_challan') {
          const orderId = await this.sales.rootOrderId(auth.businessId, bill.source_doc_type, bill.source_doc_id, transaction);

          if (orderId) await this.sales.reopenOrderReservations(auth.businessId, orderId, transaction);
        }
        // Advances this bill adjusted are open again for the next bill of the order.
        await this.sequelize.query(
          `UPDATE salesmgmt.sales_order_advance a SET adjusted_amount = a.adjusted_amount - m.amount, status = 'received', updated_at = now()
             FROM (SELECT sales_order_advance_id, sum(mop_id_amount) AS amount FROM salesmgmt.sales_register_mop
                    WHERE business_id = $1 AND sales_register_id = $2 AND sales_order_advance_id IS NOT NULL GROUP BY 1) m
            WHERE a.business_id = $1 AND a.id = m.sales_order_advance_id`,
          { bind: [auth.businessId, id], transaction },
        );
      }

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

  /**
   * Prices a bill without writing anything: settings, shift, source document, buyer (GSTIN / state), lines and
   * lots, then discounts in this order: automatic item schemes, the best bill scheme, the coupon, the cashier's
   * bill discount. Every discount ends up inside the line values before GST (GST is due on the discounted value),
   * so a return later refunds exactly what was paid. Used by save (mode 'save') and the live cart (mode 'preview',
   * which reports a missing shift / bad coupon instead of failing and does not lock the coupon).
   */
  private async price(auth: BusinessAuthUser, dto: CreateSalesBillDto, transaction: Transaction, mode: 'save' | 'preview'): Promise<PricedBill> {
    const settings = await this.sales.settings(auth.businessId, transaction);
    const location = await this.context.location(auth.businessId, dto.location_master_id, transaction);
    const date = dto.business_date ?? todayIst();
    const year = await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date, transaction);
    const blockers: { code: string; message: string }[] = [];
    const report = (error: unknown) => {
      const e = error as { message?: string; response?: { details?: { code?: string; reason?: string } } };

      blockers.push({ code: e.response?.details?.reason ?? e.response?.details?.code ?? 'ERROR', message: e.message ?? String(error) });
    };

    await this.sales.assertDayOpen(auth.businessId, location.id, date, transaction);

    let shiftId: string | null = null;

    if (dto.counter_master_id) {
      if (settings.require_open_shift) {
        try {
          shiftId = (await this.sales.openShift(auth.businessId, dto.counter_master_id, location.id, transaction)).id;
        } catch (error) {
          if (mode === 'save') throw error;
          report(error);
        }
      }
    } else if (settings.require_open_shift) {
      const error = new BadRequestException({ message: 'counter_master_id is required (an open shift is required to bill)', details: { code: 'COUNTER_REQUIRED' } });

      if (mode === 'save') throw error;
      report(error);
    }

    // Source document (order / challan / proforma / quotation) being billed.
    let source: PricedBill['source'] = null;
    const sourceLines = new Map<string, { item_master_id: string; item_child_barcode_id: string | null; item_qty: string; item_sale_rate: string; discount_pct: string }>();
    /** Order line → qty not yet billed (billing a sales order). */
    const orderBalance = new Map<string, Decimal>();

    if (dto.source_doc_type && dto.source_doc_id) {
      const meta = SALES_SOURCE_TABLE[dto.source_doc_type];
      const [row] = await this.sequelize.query<{
        id: string;
        status: string;
        customer_master_id: string | null;
        stock_posted: boolean;
        converted_doc_type: string | null;
        converted_doc_id: string | null;
        location_master_id: string;
      }>(
        `SELECT id, status, customer_master_id, stock_posted, converted_doc_type, converted_doc_id, location_master_id FROM salesmgmt.${meta.table} WHERE business_id = $1 AND id = $2 FOR UPDATE`,
        { bind: [auth.businessId, dto.source_doc_id], type: QueryTypes.SELECT, transaction },
      );

      if (!row) throw new BadRequestException({ message: `${meta.label} not found`, details: { code: 'LINKED_DOCUMENT_NOT_FOUND' } });
      if (row.status !== 'posted') throw new BadRequestException({ message: `${meta.label} must be posted before billing`, details: { code: 'LINKED_DOCUMENT_NOT_POSTED' } });
      // An order can be billed in parts: a bill already made from it leaves the balance billable (capped per line below).
      const balanceBilling = dto.source_doc_type === 'sales_order' && row.converted_doc_type === 'sales_register';

      if (row.converted_doc_id && !balanceBilling) throw new ConflictException({ message: `${meta.label} is already converted`, details: { code: 'ALREADY_CONVERTED' } });
      if (row.location_master_id !== location.id) throw new BadRequestException({ message: `${meta.label} belongs to another location`, details: { code: 'LOCATION_MISMATCH' } });

      source = { ...row, type: dto.source_doc_type };

      const lines = await this.sequelize.query<{ id: string; item_master_id: string; item_child_barcode_id: string | null; item_qty: string; item_sale_rate: string; discount_pct: string }>(
        `SELECT id, item_master_id, item_child_barcode_id, item_qty, item_sale_rate, discount_pct FROM salesmgmt.${meta.table}_details WHERE business_id = $1 AND ${meta.table}_id = $2`,
        { bind: [auth.businessId, row.id], type: QueryTypes.SELECT, transaction },
      );

      for (const l of lines) sourceLines.set(l.id, l);

      if (dto.source_doc_type === 'sales_order') {
        const fulfilment = await this.sequelize.query<{ order_line_id: string; item_qty: string; billed_qty: string }>(orderLineFulfilmentSql('o.id = $2'), {
          bind: [auth.businessId, row.id],
          type: QueryTypes.SELECT,
          transaction,
        });

        for (const f of fulfilment) orderBalance.set(f.order_line_id, D(f.item_qty).minus(f.billed_qty));
        if (balanceBilling && ![...orderBalance.values()].some((v) => v.gt(0))) {
          throw new ConflictException({ message: 'The order is fully invoiced', details: { code: 'ORDER_FULLY_INVOICED' } });
        }
      }
    }

    const customerId = dto.customer_master_id ?? source?.customer_master_id ?? null;
    const customer: CustomerRow | null = customerId ? await this.sales.customer(auth.businessId, customerId, transaction) : null;

    // Buyer GSTIN ("+ B2B GSTIN" overrides the customer master) decides B2B and inter-state supply.
    let buyerGstin = customer?.customer_gstin ?? null;
    let buyerState = customer?.customer_state_code ?? null;

    if (dto.customer_gstin) {
      const parsed = parseGstinOrUin(dto.customer_gstin);

      if (!parsed) throw new BadRequestException({ message: `${dto.customer_gstin} is not a valid GSTIN / UIN`, details: { code: 'INVALID_GSTIN', field: 'customer_gstin' } });
      buyerGstin = parsed.id;
      buyerState = parsed.stateCode;
    }

    const interState = this.sales.interState(location, buyerGstin ? { customer_gstin: buyerGstin, customer_state_code: buyerState } : null);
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

    const inclusive = settings.price_includes_tax;
    const built = await this.sales.buildLines(requests, {
      auth,
      transaction,
      location,
      settings,
      interState,
      inclusive,
      allocateLots: !challanStock,
    });

    for (const b of built) Object.assign(b.row, { scheme_discount_amount: '0.00', sales_scheme_id: null, scheme_label: null, bill_discount_amount: '0.00' });

    // A bill takes at most the unbilled balance of each order line (extra goods go on lines of their own).
    if (orderBalance.size) {
      const taken = new Map<string, Decimal>();

      requests.forEach((r, i) => {
        if (r.source_line_id) taken.set(r.source_line_id, (taken.get(r.source_line_id) ?? D(0)).plus(built[i].row.item_qty as string));
      });
      for (const [lineId, q] of taken) {
        const left = orderBalance.get(lineId) ?? D(0);

        if (q.gt(left)) {
          const error = new BadRequestException({
            message: `Order line ${requests.findIndex((r) => r.source_line_id === lineId) + 1}: ${q.toFixed(3)} is more than the ${Decimal.max(left, 0).toFixed(3)} still to invoice`,
            details: { code: 'ORDER_QTY_EXCEEDED', source_line_id: lineId, balance_qty: Decimal.max(left, 0).toFixed(3) },
          });

          if (mode === 'save') throw error;
          report(error);
        }
      }
    }

    // Item facts schemes match on, and what the cart shows (name, HSN, unit, batch, expiry).
    const itemIds = [...new Set(built.map((b) => b.row.item_master_id as string))];
    const lotIds = [...new Set(built.map((b) => b.row.item_child_barcode_id as string | null).filter((x): x is string => !!x))];
    const [facts, lots] = await Promise.all([
      this.sequelize.query<ItemFacts>(
        `SELECT im.id, im.item_name, im.item_print_name, im.item_category_id, im.item_group_id, im.item_sub_group_id, im.item_brand_id, h.item_hsn, u.item_unit_name
           FROM inventorymgmt.item_master im
           LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
           LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
          WHERE im.business_id = $1 AND im.id = ANY($2::uuid[])`,
        { bind: [auth.businessId, itemIds], type: QueryTypes.SELECT, transaction },
      ),
      lotIds.length
        ? this.sequelize.query<{ id: string; batch_no: string | null; expiry_date: string | null }>(
            'SELECT id, batch_no, expiry_date FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND id = ANY($2::uuid[])',
            { bind: [auth.businessId, lotIds], type: QueryTypes.SELECT, transaction },
          )
        : Promise.resolve([]),
    ]);
    const factOf = new Map(facts.map((f) => [f.id, f]));
    const lotOf = new Map(lots.map((l) => [l.id, l]));

    const schemeLines: SchemeLine[] = built.map((b, index) => {
      const f = factOf.get(b.row.item_master_id as string);

      return {
        index,
        item_master_id: b.row.item_master_id as string,
        item_category_id: f?.item_category_id ?? null,
        item_group_id: f?.item_group_id ?? null,
        item_sub_group_id: f?.item_sub_group_id ?? null,
        item_brand_id: f?.item_brand_id ?? null,
        qty: b.row.item_qty as string,
        rate: b.row.item_sale_rate as string,
        net: money(lineNet(b.row as PricedRow)),
        eligible: D(b.row.discount_amount as string).isZero(),
      };
    });

    // 1. Automatic item schemes ("Buy 2 @ ₹50").
    const promotions: Promotion[] = [];
    const freeQty = new Map<number, string>();
    const rules: SchemeRule[] =
      dto.apply_schemes === false ? [] : await this.schemes.liveRules(auth.businessId, location.id, pricingMoment(dto.offline_created_at), customer?.customer_tier ?? null, transaction);

    for (const d of applyItemSchemes(rules, schemeLines)) {
      const b = built[d.index];

      b.tax = addLineDiscount(b.row as PricedRow, d.amount, inclusive, interState);
      Object.assign(b.row, { scheme_discount_amount: d.amount, sales_scheme_id: d.scheme_id, scheme_label: d.label });
      if (D(d.free_qty).gt(0)) freeQty.set(d.index, d.free_qty);

      const promo = promotions.find((p) => p.sales_scheme_id === d.scheme_id);

      if (promo) {
        promo.amount = money(D(promo.amount).plus(d.amount));
        promo.line_nos.push(d.index + 1);
      } else {
        promotions.push({ sales_scheme_id: d.scheme_id, scheme_name: d.scheme_name, label: d.label, level: 'item', amount: d.amount, line_nos: [d.index + 1] });
      }
    }

    const nets = new Map(built.map((b, i) => [i, lineNet(b.row as PricedRow)]));
    const lineTotal = built.reduce((acc, b) => acc.plus(b.tax.item_row_total), new Decimal(0));
    const payable = lineTotal.plus(D(dto.other_charges));
    const shares = built.map(() => new Decimal(0));

    // 2. Best bill scheme ("₹100 off above ₹2,000").
    const billScheme = rules.length ? bestBillScheme(rules, schemeLines, nets, payable) : null;

    if (billScheme) {
      const parts = allocate(billScheme.amount, billScheme.indexes.map((i) => nets.get(i)!));

      billScheme.indexes.forEach((i, k) => (shares[i] = shares[i].plus(parts[k])));
      promotions.push({
        sales_scheme_id: billScheme.rule.id,
        scheme_name: billScheme.rule.scheme_name,
        label: billScheme.rule.scheme_label ?? billScheme.rule.scheme_name,
        level: 'bill',
        amount: billScheme.amount,
        line_nos: billScheme.indexes.map((i) => i + 1),
      });
    }

    // 3. Coupon.
    let coupon: PricedBill['coupon'] = null;
    let couponAmount = new Decimal(0);

    if (dto.coupon_code) {
      try {
        const c = await this.schemes.couponForBill(auth.businessId, dto.coupon_code, { locationId: location.id, date, customerId: customer?.id ?? null, lock: mode === 'save' }, transaction);
        const base = built.reduce((acc, _b, i) => acc.plus(nets.get(i)!.minus(shares[i])), new Decimal(0));
        const result = couponDiscount(c, base, payable);

        if ('reason' in result) {
          throw new BadRequestException({ message: `Coupon ${c.coupon_code} ${result.reason}`, details: { code: 'COUPON_INVALID', reason: 'NOT_APPLICABLE' } });
        }
        coupon = { id: c.id, coupon_code: c.coupon_code, amount: result.amount };
        couponAmount = D(result.amount);
      } catch (error) {
        if (mode === 'save') throw error;
        report(error);
      }
    }

    // 4. The cashier's bill discount (limit checked on the amount typed).
    const manual = D(dto.other_discounts);

    if (manual.isNegative()) throw new BadRequestException({ message: 'other_discounts cannot be negative', details: { code: 'INVALID_AMOUNT' } });
    if (lineTotal.gt(0) && manual.div(lineTotal).times(100).gt(settings.max_bill_discount_pct)) {
      await this.permissions.assert(auth, 'salesmgmt.discount.override', `Bill discount is above the ${D(settings.max_bill_discount_pct).toFixed(2)}% limit`, transaction);
    }

    const pool = manual.plus(couponAmount);

    if (pool.gt(0)) {
      const remaining = built.map((_b, i) => nets.get(i)!.minus(shares[i]));
      const left = remaining.reduce((acc, r) => acc.plus(r), new Decimal(0));

      if (pool.gt(left)) throw new BadRequestException({ message: `Discounts (${money(pool)}) exceed the bill value (${money(left)})`, details: { code: 'INVALID_AMOUNT' } });
      allocate(pool, remaining).forEach((p, i) => (shares[i] = shares[i].plus(p)));
    }

    shares.forEach((share, i) => {
      if (share.lte(0)) return;
      built[i].tax = addLineDiscount(built[i].row as PricedRow, share, inclusive, interState);
      built[i].row.bill_discount_amount = money(share);
    });

    let totals: SalesTotals;

    try {
      totals = computeSalesTotals(built.map((b) => b.tax), { other_charges: dto.other_charges }, settings.round_off_to);
    } catch (error) {
      throw new BadRequestException({ message: (error as Error).message, details: { code: 'INVALID_AMOUNT' } });
    }

    // discount_total = item + scheme discounts; other_discounts = bill scheme + coupon + bill discount (already inside the lines).
    const billShares = shares.reduce((acc, s) => acc.plus(s), new Decimal(0));

    totals = { ...totals, discount_total: money(D(totals.discount_total).minus(billShares)), other_discounts: money(billShares) };

    return {
      settings,
      location,
      year,
      date,
      shiftId,
      source,
      customer,
      buyerGstin,
      buyerState,
      interState,
      challanStock,
      built,
      totals,
      schemeDiscountTotal: money(built.reduce((acc, b) => acc.plus(b.row.scheme_discount_amount as string), new Decimal(0))),
      promotions,
      freeQty,
      coupon,
      blockers,
      factOf,
      lotOf,
    };
  }

  private async createInTransaction(auth: BusinessAuthUser, dto: CreateSalesBillDto, transaction: Transaction) {
    const p = await this.price(auth, dto, transaction, 'save');
    const { settings, location, year, date, shiftId, source, customer, interState, challanStock, built, totals } = p;

    const total = D(totals.total_amount);
    // Advances received against the order are applied first; the payments sent cover the rest.
    const advance = await this.planAdvances(auth.businessId, source, customer?.id ?? null, total, transaction, true);
    const plan = await this.planPayments(auth, dto.payments ?? [], total.minus(advance.total), customer?.id ?? null, shiftId, false, transaction);
    const paid = Decimal.min(plan.paid.plus(advance.total), total);
    const balance = total.minus(paid);

    if (balance.gt(0)) {
      if (!customer) throw new BadRequestException({ message: `Payment is short by ${money(balance)}; select a credit customer`, details: { code: 'PAYMENT_SHORT', balance: money(balance) } });
      if (!settings.allow_credit_sales || !customer.customer_allow_credit) {
        throw new BadRequestException({ message: `${customer.customer_name} is not allowed credit`, details: { code: 'CREDIT_NOT_ALLOWED', balance: money(balance) } });
      }
      if (customer.customer_credit_limit) {
        // Lock the customer row so two counters cannot both pass the limit check.
        await this.sequelize.query('SELECT 1 FROM customermgmt.customer_master WHERE business_id = $1 AND id = $2 FOR UPDATE', {
          bind: [auth.businessId, customer.id],
          transaction,
        });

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
    const billNum = await nextDocNo(this.sequelize, transaction, 'salesmgmt.sales_register', auth.businessId, year.id, settings.bill_number_prefix, salesDocYear(year.fy_label));
    const [business] = await this.sequelize.query<{ offline_stock_policy: string }>('SELECT offline_stock_policy FROM mastercreations.business_master WHERE id = $1', {
      bind: [auth.businessId],
      type: QueryTypes.SELECT,
      transaction,
    });
    const [gst] = await this.sequelize.query<{ einvoice_enabled: boolean }>(
      `SELECT g.einvoice_enabled FROM mastercreations.location_master l
         JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
        WHERE l.business_id = $1 AND l.id = $2`,
      { bind: [auth.businessId, location.id], type: QueryTypes.SELECT, transaction },
    );
    const offline = !!dto.offline_created_at;
    const customerAddress = customer ? [customer.customer_add1, customer.customer_add2, customer.customer_city, customer.customer_pincode].filter(Boolean).join(', ') || null : null;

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
        customer_gstin: p.buyerGstin,
        customer_state_code: p.buyerState,
        billing_address: dto.billing_address ?? customerAddress,
        shipping_address: dto.shipping_address ?? null,
        place_of_supply: interState ? p.buyerState : location.state_code,
        is_inter_state: interState,
        sale_date_time: offline ? new Date(dto.offline_created_at!) : new Date(),
        business_date: date,
        sales_agent_master_id: dto.sales_agent_master_id ?? null,
        price_includes_tax: settings.price_includes_tax,
        ...totals,
        scheme_discount_total: p.schemeDiscountTotal,
        coupon_discount: p.coupon?.amount ?? '0.00',
        sales_coupon_id: p.coupon?.id ?? null,
        coupon_code: p.coupon?.coupon_code ?? null,
        einvoice_status: gst?.einvoice_enabled && p.buyerGstin ? 'pending' : 'not_applicable',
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
    await this.applyAdvances(auth, bill.id, advance, transaction);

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
      // The order behind the bill (directly, or through a proforma) no longer holds the stock.
      const orderId = await this.sales.rootOrderId(auth.businessId, source.type, source.id, transaction);

      if (orderId) await this.sales.fulfilOrderReservations(auth.businessId, orderId, transaction);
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

  /**
   * Unadjusted advances of the order behind a bill (same customer), oldest first, up to the bill total.
   * `lock` takes the advance rows FOR UPDATE (save); preview reads without locking.
   */
  private async planAdvances(
    businessId: string,
    source: PricedBill['source'],
    customerId: string | null,
    total: Decimal,
    transaction: Transaction,
    lock = false,
  ): Promise<AdvancePlan> {
    const none: AdvancePlan = { rows: [], total: new Decimal(0) };

    if (!source || !customerId) return none;

    // The order behind the bill holds the advances; a standalone proforma holds its own.
    const holder = await this.advances.holderFor(businessId, source.type, source.id, transaction);

    if (!holder) return none;

    const w = this.advances.holderSql(holder, 2);
    const open = await this.sequelize.query<{ id: string; receipt_no: string; mode_of_payment_id: string; mop_account_id: string | null; balance: string }>(
      `SELECT a.id, a.receipt_no, a.mode_of_payment_id, a.mop_account_id, (a.amount - a.adjusted_amount - a.refunded_amount)::text AS balance
         FROM salesmgmt.sales_order_advance a
        WHERE a.business_id = $1 AND ${w.sql} AND a.customer_master_id = $3 AND a.status = 'received' AND a.amount - a.adjusted_amount - a.refunded_amount > 0
        ORDER BY a.created_at${lock ? ' FOR UPDATE' : ''}`,
      { bind: [businessId, w.bind, customerId], type: QueryTypes.SELECT, transaction },
    );
    const rows: AdvancePlan['rows'] = [];
    let left = total;

    for (const a of open) {
      if (left.lte(0)) break;

      const take = Decimal.min(left, a.balance);

      rows.push({ id: a.id, receipt_no: a.receipt_no, mode_of_payment_id: a.mode_of_payment_id, mop_account_id: a.mop_account_id, amount: take });
      left = left.minus(take);
    }

    return { rows, total: total.minus(left) };
  }

  /** Records each adjusted advance as a bill payment row (no shift: the money was counted when the advance was taken). */
  private async applyAdvances(auth: BusinessAuthUser, billId: string, plan: AdvancePlan, transaction: Transaction) {
    for (const a of plan.rows) {
      await this.sequelize.query(
        `INSERT INTO salesmgmt.sales_register_mop (business_id, sales_register_id, mode_of_payment_id, mop_account_id, mop_id_amount, mop_amount_reference_no,
                cashier_shift_id, is_collection, sales_order_advance_id, created_at, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, NULL, false, $7, now(), $8)`,
        { bind: [auth.businessId, billId, a.mode_of_payment_id, a.mop_account_id, money(a.amount), a.receipt_no, a.id, auth.actorId], transaction },
      );
      await this.sequelize.query(
        `UPDATE salesmgmt.sales_order_advance SET adjusted_amount = adjusted_amount + $3,
                status = CASE WHEN adjusted_amount + $3 + refunded_amount >= amount THEN 'adjusted' ELSE 'received' END, updated_at = now(), updated_by = $4
          WHERE business_id = $1 AND id = $2`,
        { bind: [auth.businessId, a.id, money(a.amount), auth.actorId], transaction },
      );
    }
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
