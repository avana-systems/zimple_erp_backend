import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, money, qty } from '../../../common/utils/money.util';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { SupplierPaymentService } from '../supplier-payment/supplier-payment.service';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { loadTiers, PricedTier, priceTier } from '../../inventorymgmt/item-price-tier/item-price-tier.util';
import { checkReceiptBatches } from '../purchase-document/purchase-batch.util';
import { StockStatus, stockStatus } from '../purchase-document/stock-status.util';
import {
  BatchCheckQueryDto,
  FrequentSuppliersQueryDto,
  ImportLinesQueryDto,
  PurchaseEntryContextQueryDto,
  PurchaseItemSearchQueryDto,
  PurchaseScanQueryDto,
  QuickCategoriesQueryDto,
} from './purchase-entry.dto';
import { PurchaseInvoiceRegisterService } from './purchase-invoice-register.service';
import { PurchaseMatchService } from './purchase-match.service';

type Row = Record<string, unknown>;

/** An item as the purchase entry grid needs it: classification, GST, stock and what this supplier last charged. */
export interface PurchaseItemRow {
  item_master_id: string;
  item_name: string;
  item_master_product_code: string | null;
  item_barcode: string | null;
  item_structure: string;
  /** False for bundles (they hold no stock and are bought as their components). */
  purchasable: boolean;
  item_category_id: string | null;
  item_category_name: string | null;
  item_brand_name: string | null;
  item_unit_name: string | null;
  /** Pack the item is bought in ("Pouch Pack (Box of 15)"): units per case and the case unit. */
  item_case_size: string | null;
  item_case_unit_name: string | null;
  item_hsn: string | null;
  item_tax_master_id: string | null;
  gst_rate: string | null;
  cess_rate: string | null;
  item_default_mrp: string | null;
  item_default_sales_rate: string | null;
  item_is_batch_tracked: boolean;
  item_is_expiry_tracked: boolean;
  item_is_serial_tracked: boolean;
  stock_qty: string;
  /** Reorder level at the location (null without a location or level): "45 Ltr (Low)". */
  reorder_min_qty: string | null;
  reorder_qty: string | null;
  reorder_max_qty: string | null;
  lead_time_days: number | null;
  preferred_supplier_id: string | null;
  stock_status: StockStatus;
  /** The item's current selling tiers (T1, T2, …) as the Tier Pricing panel shows them. */
  price_tiers: PricedTier[];
  last_purchase: {
    item_child_purchase_rate: string;
    discount_pct: string;
    item_child_mrp: string | null;
    item_child_free_qty: string;
    batch_no: string | null;
    purchase_invoice_date: string;
    purchase_entry_no: string | null;
  } | null;
  last_rate_any_supplier: string | null;
}

/** Fixed bind positions of itemRows(); filters start at $6. */
const ITEM_SELECT = `
  SELECT im.id AS item_master_id, im.item_name, im.item_master_product_code, im.item_structure,
         im.item_structure <> 'bundle' AS purchasable,
         (SELECT b.item_barcode FROM inventorymgmt.item_barcode b
           WHERE b.business_id = im.business_id AND b.item_master_id = im.id ORDER BY b.is_primary DESC, b.item_barcode_code LIMIT 1) AS item_barcode,
         im.item_category_id, c.item_category_name, br.item_brand_name, u.item_unit_name, im.item_case_size, cu.item_unit_name AS item_case_unit_name, h.item_hsn,
         t.id AS item_tax_master_id, t.item_tax_rate AS gst_rate, t.item_cess_rate AS cess_rate,
         im.item_default_mrp, im.item_default_sales_rate, im.item_is_batch_tracked, im.item_is_expiry_tracked, im.item_is_serial_tracked,
         COALESCE((SELECT sum(sr.item_qty) FROM inventorymgmt.stock_register sr
                    WHERE sr.business_id = im.business_id AND sr.item_master_id = im.id
                      AND ($3::uuid IS NULL OR sr.location_master_id = $3)), 0) AS stock_qty,
         CASE WHEN ls.item_child_purchase_rate IS NULL THEN NULL ELSE json_build_object(
           'item_child_purchase_rate', ls.item_child_purchase_rate::text, 'discount_pct', ls.discount_pct::text, 'item_child_mrp', ls.item_child_mrp::text,
           'item_child_free_qty', ls.item_child_free_qty::text, 'batch_no', ls.batch_no,
           'purchase_invoice_date', ls.purchase_invoice_date, 'purchase_entry_no', ls.purchase_entry_no) END AS last_purchase,
         la.item_child_purchase_rate AS last_rate_any_supplier,
         rl.min_qty AS reorder_min_qty, rl.reorder_qty, rl.max_qty AS reorder_max_qty, rl.lead_time_days, rl.preferred_supplier_id
    FROM inventorymgmt.item_master im
    LEFT JOIN inventorymgmt.item_reorder_level rl ON rl.business_id = im.business_id AND rl.item_master_id = im.id AND rl.location_master_id = $3::uuid
    LEFT JOIN inventorymgmt.item_category c ON c.business_id = im.business_id AND c.id = im.item_category_id
    LEFT JOIN inventorymgmt.item_brand br ON br.business_id = im.business_id AND br.id = im.item_brand_id
    LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
    LEFT JOIN inventorymgmt.item_unit cu ON cu.business_id = im.business_id AND cu.id = im.item_case_unit_id
    LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
    LEFT JOIN inventorymgmt.item_tax_master t ON t.business_id = im.business_id AND t.id = im.item_tax_master_id
    LEFT JOIN LATERAL (
      SELECT d.item_child_purchase_rate, d.discount_pct, d.item_child_mrp, d.item_child_free_qty, d.batch_no, i.purchase_invoice_date, i.purchase_entry_no
        FROM purchasemgmt.purchase_invoice_register_details d
        JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = d.business_id AND i.id = d.purchase_invoice_register_id
       WHERE $2::uuid IS NOT NULL AND d.business_id = im.business_id AND d.item_master_id = im.id AND i.status = 'posted' AND i.account_master_id = $2
       ORDER BY i.purchase_invoice_date DESC, i.purchase_invoice_register_code DESC, d.line_no LIMIT 1) ls ON true
    LEFT JOIN LATERAL (
      SELECT d.item_child_purchase_rate
        FROM purchasemgmt.purchase_invoice_register_details d
        JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = d.business_id AND i.id = d.purchase_invoice_register_id
       WHERE d.business_id = im.business_id AND d.item_master_id = im.id AND i.status = 'posted'
       ORDER BY i.purchase_invoice_date DESC, i.purchase_invoice_register_code DESC LIMIT 1) la ON true
   WHERE im.business_id = $1 AND im.is_active`;

/**
 * Read models behind the Purchase Invoice entry screen (everything except saving, which is the invoice register):
 * supplier side panel, item scan / search with last purchase terms, rapid inward categories and PO / GRN import.
 */
@Injectable()
export class PurchaseEntryService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly accounts: AccountsMasterService,
    private readonly payments: SupplierPaymentService,
    private readonly posting: PostingContextService,
    private readonly invoices: PurchaseInvoiceRegisterService,
    private readonly match: PurchaseMatchService,
  ) {}

  // ------------------------------------------------------------------ screen context

  /**
   * Everything the entry screen shows around the grid, in one call: receiving location, financial year / quarter
   * ("FY 2024-25 (Q3)") and whether the period accepts bills, the next bill number ("PINV/24-25/0895 (Draft)", not
   * reserved), the location's GST registration ("GSTN Active", e-invoice / e-way flags) and GSP connection, who is
   * entering the bill and their role, the "Recall Held Bills" badge, posted bills still awaiting GSTR-2B, and the
   * purchase counter with its open shift ("Terminal 04 · Shift"). A missing year or closed period is reported in
   * `can_post` / `blockers` rather than refused, so the screen can still open.
   */
  async context(auth: BusinessAuthUser, q: PurchaseEntryContextQueryDto) {
    const businessId = auth.businessId;
    const base = await this.screenContext(auth, q.location_master_id, q.bill_date ?? todayIst());
    const location = base.location;

    const [[badges], counters] = await Promise.all([
      this.sequelize.query<{ held_bills: number; itc_pending: number; drafts: number }>(
        `SELECT (SELECT count(*)::int FROM purchasemgmt.purchase_bill_pending WHERE business_id = $1 AND location_master_id = $2) AS held_bills,
                (SELECT count(*)::int FROM purchasemgmt.purchase_invoice_register
                  WHERE business_id = $1 AND location_master_id = $2 AND status = 'posted' AND itc_status = 'pending') AS itc_pending,
                (SELECT count(*)::int FROM purchasemgmt.purchase_invoice_register
                  WHERE business_id = $1 AND location_master_id = $2 AND status = 'draft') AS drafts`,
        { bind: [businessId, location.id], type: QueryTypes.SELECT },
      ),
      this.sequelize.query<{ id: string; counter_master_code: number; counter_name: string; counter_device_id: string | null; shift: Row | null }>(
        `SELECT c.id, c.counter_master_code, c.counter_name, c.counter_device_id,
                (SELECT json_build_object('cashier_shift_id', s.id, 'cashier_shift_code', s.cashier_shift_code, 'business_date', s.business_date,
                                          'opened_at', s.opened_at, 'employee_master_id', s.employee_master_id,
                                          'employee_name', (SELECT trim(e.first_name || ' ' || coalesce(e.last_name, '')) FROM mastercreations.employee_master e
                                                             WHERE e.business_id = s.business_id AND e.id = s.employee_master_id))
                   FROM salesmgmt.cashier_shift s
                  WHERE s.business_id = c.business_id AND s.counter_master_id = c.id AND s.status = 'open'
                  ORDER BY s.opened_at DESC LIMIT 1) AS shift
           FROM salesmgmt.counter_master c
          WHERE c.business_id = $1 AND c.location_master_id = $2 AND c.is_active AND ($3::uuid IS NULL OR c.id = $3)
          ORDER BY c.counter_master_code`,
        { bind: [businessId, location.id, q.counter_master_id ?? null], type: QueryTypes.SELECT },
      ),
    ]);

    if (q.counter_master_id && !counters.length) {
      throw new BadRequestException({ message: 'Counter not found, inactive or at another location', details: { code: 'COUNTER_NOT_FOUND' } });
    }

    const counter = counters[0] ?? null;
    const { date, ...shared } = base;

    return {
      bill_date: date,
      ...shared,
      bill_no: {
        /** Shown with "(Draft)": the number is given only when the bill is saved, and may move on if another bill is saved first. */
        next_purchase_entry_no: base.financial_year ? await this.invoices.peekEntryNo(businessId, base.financial_year.fy_label) : null,
        reserved: false,
      },
      counter: counter
        ? { counter_master_id: counter.id, counter_master_code: counter.counter_master_code, counter_name: counter.counter_name, counter_device_id: counter.counter_device_id, open_shift: counter.shift }
        : null,
      counters: counters.map((c) => ({ counter_master_id: c.id, counter_master_code: c.counter_master_code, counter_name: c.counter_name, has_open_shift: !!c.shift })),
      badges: { held_bills: badges.held_bills, draft_bills: badges.drafts, itc_pending: badges.itc_pending },
    };
  }

  /**
   * Header shared by the purchase entry screens (bill and order): location, financial year + quarter of `date`
   * ("FY 2024-25 (Q3)"), the location's GST registration ("GSTN Active"), GSP connection ("GSTR-2B & Supplier Portal
   * Synced"), who is entering and their roles, and blockers (no / closed year, before books begin, locked period).
   */
  async screenContext(auth: BusinessAuthUser, locationId: string, date: string) {
    const businessId = auth.businessId;
    const location = await this.posting.location(businessId, locationId);

    const [[year], [gst], [person]] = await Promise.all([
      this.sequelize.query<{ id: string; fy_label: string; start_date: string; end_date: string; books_begin_date: string; status: string; period_no: number | null; period_status: string | null }>(
        `SELECT y.id, y.fy_label, y.start_date, y.end_date, y.books_begin_date, y.status, p.period_no, p.status AS period_status
           FROM accounts.financial_year y
           LEFT JOIN accounts.financial_period p ON p.business_id = y.business_id AND p.financial_year_id = y.id AND $3::date BETWEEN p.start_date AND p.end_date
          WHERE y.business_id = $1 AND y.legal_entity_master_id = $2 AND $3::date BETWEEN y.start_date AND y.end_date`,
        { bind: [businessId, location.legal_entity_master_id, date], type: QueryTypes.SELECT },
      ),
      this.sequelize.query<{ id: string; gstin: string; state_code: string; registration_type: string; einvoice_enabled: boolean; ewaybill_enabled: boolean; is_active: boolean; effective_from: string; effective_to: string | null }>(
        `SELECT g.id, g.gstin, g.state_code, g.registration_type, g.einvoice_enabled, g.ewaybill_enabled, g.is_active, g.effective_from, g.effective_to
           FROM mastercreations.location_master l
           JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
          WHERE l.business_id = $1 AND l.id = $2`,
        { bind: [businessId, location.id], type: QueryTypes.SELECT },
      ),
      auth.principal === 'employee'
        ? this.sequelize.query<{ name: string; roles: string[] | null }>(
            `SELECT trim(e.first_name || ' ' || coalesce(e.last_name, '')) AS name,
                    (SELECT array_agg(DISTINCT r.role_name ORDER BY r.role_name)
                       FROM mastercreations.employee_role_scope rs
                       JOIN mastercreations.role_master r ON r.business_id = rs.business_id AND r.id = rs.role_master_id
                      WHERE rs.business_id = e.business_id AND rs.employee_master_id = e.id
                        AND (rs.location_master_id IS NULL OR rs.location_master_id = $3)
                        AND rs.valid_from <= now() AND (rs.valid_to IS NULL OR rs.valid_to > now())) AS roles
               FROM mastercreations.employee_master e WHERE e.business_id = $1 AND e.id = $2`,
            { bind: [businessId, auth.employeeId, location.id], type: QueryTypes.SELECT },
          )
        : this.sequelize.query<{ name: string; roles: string[] | null }>(
            `SELECT trim(first_name || ' ' || coalesce(last_name, '')) AS name, ARRAY['Owner']::text[] AS roles FROM mastercreations.owner_master WHERE id = $1`,
            { bind: [auth.ownerId], type: QueryTypes.SELECT },
          ),
    ]);

    const blockers: { code: string; message: string }[] = [];

    if (!year) blockers.push({ code: 'NO_FINANCIAL_YEAR', message: `No financial year covers ${date}` });
    else {
      if (year.status !== 'open') blockers.push({ code: 'FINANCIAL_YEAR_CLOSED', message: `Financial year ${year.fy_label} is closed` });
      if (date < year.books_begin_date) blockers.push({ code: 'BEFORE_BOOKS_BEGIN', message: `Date is before books begin (${year.books_begin_date})` });
      if (year.period_status === 'locked') blockers.push({ code: 'PERIOD_LOCKED', message: 'The period of this date is locked' });
    }

    // Quarter of the financial year the date falls in (Apr–Jun = Q1 for an April year).
    const quarter = year
      ? Math.floor(((Number(date.slice(0, 4)) - Number(year.start_date.slice(0, 4))) * 12 + Number(date.slice(5, 7)) - Number(year.start_date.slice(5, 7))) / 3) + 1
      : null;
    const gstActive = !!gst && gst.is_active && gst.effective_from <= date && (!gst.effective_to || gst.effective_to >= date);

    return {
      date,
      location: { id: location.id, location_name: location.location_name, state_code: location.state_code, legal_entity_master_id: location.legal_entity_master_id },
      financial_year: year
        ? {
            id: year.id,
            fy_label: year.fy_label,
            start_date: year.start_date,
            end_date: year.end_date,
            status: year.status,
            quarter,
            quarter_label: `Q${quarter}`,
            period_no: year.period_no,
            period_status: year.period_status,
          }
        : null,
      gst: gst
        ? {
            gst_registration_id: gst.id,
            gstin: gst.gstin,
            state_code: gst.state_code,
            registration_type: gst.registration_type,
            active: gstActive,
            einvoice_enabled: gst.einvoice_enabled,
            ewaybill_enabled: gst.ewaybill_enabled,
          }
        : null,
      /** GST Suvidha Provider for GSTR-2B / e-invoice / e-way sync; configured: false until one is connected (sync shows as manual). */
      gsp: { ...this.match.gstr2bProvider, last_synced_at: null },
      purchaser: { principal: auth.principal, actor_id: auth.actorId, name: person?.name ?? null, roles: person?.roles ?? [] },
      can_post: blockers.length === 0,
      blockers,
    };
  }

  /**
   * "Search a vendor or pick from frequent catalog": active suppliers ranked by posted bills in the last `days`
   * (90 by default), with their last bill, spend and payment terms; suppliers with no recent bill are not listed.
   */
  async frequentSuppliers(businessId: string, q: FrequentSuppliersQueryDto) {
    const rows = await this.sequelize.query<{ acc_cred_period: number | null; accounts_master_code: number } & Row>(
      `SELECT a.id AS account_master_id, a.accounts_master_code, a.acc_name, a.acc_gstin, a.acc_mob, a.acc_city, a.acc_supplier_tier, a.acc_cred_period,
              count(*)::int AS bills, sum(i.net_amount)::text AS billed_amount,
              max(i.purchase_invoice_date) AS last_bill_date
         FROM purchasemgmt.purchase_invoice_register i
         JOIN accounts.accounts_master a ON a.business_id = i.business_id AND a.id = i.account_master_id
        WHERE i.business_id = $1 AND i.status = 'posted' AND a.is_active
          AND i.purchase_invoice_date >= (CURRENT_DATE - $2::int)
          AND ($3::uuid IS NULL OR i.location_master_id = $3)
        GROUP BY a.business_id, a.id
        ORDER BY count(*) DESC, max(i.purchase_invoice_date) DESC, a.acc_name
        LIMIT $4`,
      { bind: [businessId, q.days ?? 90, q.location_master_id ?? null, q.limit ?? 8], type: QueryTypes.SELECT },
    );

    return rows.map((r) => ({
      ...r,
      vendor_code: `VEND-${String(r.accounts_master_code).padStart(5, '0')}`,
      billed_amount: money(r.billed_amount as string),
      payment_terms: { credit_days: r.acc_cred_period ?? 0, label: (r.acc_cred_period ?? 0) > 0 ? `Net ${r.acc_cred_period} Days` : 'Immediate' },
    }));
  }

  // ------------------------------------------------------------------ supplier panel

  /**
   * Supplier card: vendor code, GSTIN, address, tier, payment terms, ledger balance and credit limit use
   * ("LEDGER BALANCE ₹4,82,900 · 82% Limit · Net 30 Days").
   * Ledger balance (payable, Cr positive) = opening balance + posted bills − posted returns − posted payments.
   */
  async supplierPanel(businessId: string, supplierId: string) {
    const supplier = await this.accounts.getSupplier(businessId, supplierId);
    const [totals] = await this.sequelize.query<{ invoiced: string; returned: string; paid: string; bills: number; last_bill: Row | null }>(
      `SELECT
         (SELECT COALESCE(sum(net_amount), 0) FROM purchasemgmt.purchase_invoice_register WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted') AS invoiced,
         (SELECT COALESCE(sum(net_amount), 0) FROM purchasemgmt.purchase_returns_register WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted') AS returned,
         (SELECT COALESCE(sum(amount), 0) FROM purchasemgmt.supplier_payment WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted') AS paid,
         (SELECT count(*)::int FROM purchasemgmt.purchase_invoice_register WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted') AS bills,
         (SELECT json_build_object('id', id, 'purchase_entry_no', purchase_entry_no, 'purchase_invoice_no', purchase_invoice_no,
                                   'purchase_invoice_date', purchase_invoice_date, 'net_amount', net_amount::text)
            FROM purchasemgmt.purchase_invoice_register WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted'
           ORDER BY purchase_invoice_date DESC, purchase_invoice_register_code DESC LIMIT 1) AS last_bill`,
      { bind: [businessId, supplierId], type: QueryTypes.SELECT },
    );
    const [open, advances] = await Promise.all([this.payments.outstanding(businessId, supplierId), this.payments.advances(businessId, supplierId)]);
    const today = todayIst();
    const opening = supplier.acc_opp_bal_type === 'Dr' ? D(supplier.acc_opp_bal).neg() : D(supplier.acc_opp_bal);
    const balance = opening.plus(totals.invoiced).minus(totals.returned).minus(totals.paid);
    const limit = supplier.acc_cred_limit ? D(supplier.acc_cred_limit) : null;
    const overdue = open.filter((o) => (o.due_date ?? o.purchase_invoice_date) < today);
    const sum = (rows: { outstanding?: string; available?: string }[], key: 'outstanding' | 'available') =>
      money(rows.reduce((acc, r) => acc.plus(r[key] ?? 0), new Decimal(0)));
    const days = supplier.acc_cred_period ?? 0;

    return {
      account_master_id: supplier.id,
      vendor_code: `VEND-${String(supplier.accounts_master_code).padStart(5, '0')}`,
      acc_name: supplier.acc_name,
      acc_gstin: supplier.acc_gstin,
      acc_state_code: supplier.acc_state_code,
      address: [supplier.acc_add1, supplier.acc_add2, [supplier.acc_city, supplier.acc_pincode].filter(Boolean).join(' - ')].filter(Boolean).join(', ') || null,
      acc_mob: supplier.acc_mob,
      acc_email: supplier.acc_email,
      acc_supplier_tier: supplier.acc_supplier_tier,
      is_active: supplier.is_active,
      payment_terms: { credit_days: days, label: days > 0 ? `Net ${days} Days` : 'Immediate' },
      ledger: {
        opening_balance: money(opening),
        invoiced: money(totals.invoiced),
        returned: money(totals.returned),
        paid: money(totals.paid),
        /** Positive = we owe the supplier. */
        balance: money(balance),
        balance_type: balance.isNegative() ? 'Dr' : 'Cr',
      },
      credit: {
        limit: limit ? money(limit) : null,
        used_pct: limit && limit.gt(0) ? Decimal.max(0, balance).div(limit).times(100).toFixed(2) : null,
        available: limit ? money(limit.minus(Decimal.max(0, balance))) : null,
        over_limit: limit ? balance.gt(limit) : false,
      },
      outstanding: { bills: open.length, amount: sum(open, 'outstanding'), overdue_bills: overdue.length, overdue_amount: sum(overdue, 'outstanding') },
      advances: { count: advances.length, available: sum(advances, 'available') },
      posted_bills: totals.bills,
      last_bill: totals.last_bill,
    };
  }

  // ------------------------------------------------------------------ items

  /** "Search Item Name, Brand, HSN…" (ALT+S): matches name, SKU, brand, HSN prefix or exact barcode. Items this supplier sold before come first. */
  async searchItems(businessId: string, q: PurchaseItemSearchQueryDto): Promise<PurchaseItemRow[]> {
    const term = q.search?.trim() ?? '';
    const where = `
      AND ($6::text = '' OR im.item_name ILIKE $7 OR im.item_master_product_code ILIKE $7 OR br.item_brand_name ILIKE $7 OR h.item_hsn LIKE $8
           OR EXISTS (SELECT 1 FROM inventorymgmt.item_barcode b WHERE b.business_id = im.business_id AND b.item_master_id = im.id AND b.item_barcode = $6))
      AND ($9::uuid IS NULL OR im.item_category_id = $9
           OR EXISTS (SELECT 1 FROM inventorymgmt.item_master_category_link cl WHERE cl.business_id = im.business_id AND cl.item_master_id = im.id AND cl.item_category_id = $9))
      AND ($10::boolean IS NOT TRUE OR ls.item_child_purchase_rate IS NOT NULL)`;

    return this.itemRows(businessId, q.account_master_id ?? null, q.location_master_id ?? null, q.limit ?? 25, where, [
      term,
      `%${term}%`,
      `${term}%`,
      q.item_category_id ?? null,
      q.supplier_items_only ?? false,
    ]);
  }

  /** "Scan Barcode, EAN, or SKU (F2)": lot barcode → item barcode → SKU, with the item's purchase row. */
  async scan(businessId: string, code: string, q: PurchaseScanQueryDto) {
    const value = code.trim();

    if (!value) throw new BadRequestException({ message: 'Scan a code', details: { code: 'CODE_REQUIRED' } });

    const [lot] = await this.sequelize.query<{ item_master_id: string } & Row>(
      `SELECT item_master_id, id AS item_child_barcode_id, item_child_barcode, item_child_purchase_rate, item_child_mrp, item_child_sales_rate,
              batch_no, mfg_date, expiry_date
         FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND item_child_barcode = $2`,
      { bind: [businessId, value], type: QueryTypes.SELECT },
    );
    let match: 'child_barcode' | 'item_barcode' | 'product_code' = 'child_barcode';
    let itemId = lot?.item_master_id;

    if (!itemId) {
      const [found] = await this.sequelize.query<{ item_master_id: string; match: 'item_barcode' | 'product_code' }>(
        `SELECT item_master_id, 'item_barcode' AS match FROM inventorymgmt.item_barcode WHERE business_id = $1 AND item_barcode = $2
         UNION ALL
         SELECT id, 'product_code' FROM inventorymgmt.item_master WHERE business_id = $1 AND item_master_product_code = upper($2)
         LIMIT 1`,
        { bind: [businessId, value], type: QueryTypes.SELECT },
      );

      itemId = found?.item_master_id;
      match = found?.match ?? match;
    }
    if (!itemId) throw new NotFoundException({ message: `No item or lot for "${value}"`, details: { code: 'CODE_NOT_FOUND' } });

    const [item] = await this.itemRows(businessId, q.account_master_id ?? null, q.location_master_id ?? null, 1, 'AND im.id = $6', [itemId]);

    if (!item) throw new NotFoundException({ message: `Item for "${value}" is inactive`, details: { code: 'INACTIVE_REFERENCE' } });

    const { item_master_id: _ignored, ...lotFields } = lot ?? ({} as Row);

    return { match, scanned: value, item, lot: lot ? lotFields : null };
  }

  /**
   * "Rapid Inward Templates & FMCG Categories": categories with their SKU count, GST rates and most common HSN
   * ("Staples & Atta · 24 SKUs · HSN 1101", "Edible Oils · 18 SKUs · 5% GST"). With a supplier, also how many of
   * those SKUs the supplier has billed before; supplier_items_only keeps just those categories.
   */
  async quickCategories(businessId: string, q: QuickCategoriesQueryDto) {
    return this.sequelize.query(
      `WITH items AS (
         SELECT im.id, im.item_category_id, t.item_tax_rate, h.item_hsn,
                ($2::uuid IS NOT NULL AND EXISTS (
                  SELECT 1 FROM purchasemgmt.purchase_invoice_register_details d
                    JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = d.business_id AND i.id = d.purchase_invoice_register_id
                   WHERE d.business_id = im.business_id AND d.item_master_id = im.id AND i.account_master_id = $2 AND i.status = 'posted')) AS from_supplier
           FROM inventorymgmt.item_master im
           LEFT JOIN inventorymgmt.item_tax_master t ON t.business_id = im.business_id AND t.id = im.item_tax_master_id
           LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
          WHERE im.business_id = $1 AND im.is_active AND im.item_structure <> 'bundle' AND im.item_category_id IS NOT NULL)
       SELECT c.id AS item_category_id, c.item_category_name, count(*)::int AS sku_count,
              count(*) FILTER (WHERE items.from_supplier)::int AS supplier_sku_count,
              array_agg(DISTINCT items.item_tax_rate ORDER BY items.item_tax_rate) FILTER (WHERE items.item_tax_rate IS NOT NULL) AS gst_rates,
              mode() WITHIN GROUP (ORDER BY items.item_hsn) AS common_hsn
         FROM items JOIN inventorymgmt.item_category c ON c.business_id = $1 AND c.id = items.item_category_id
        WHERE c.is_active
        GROUP BY c.id, c.item_category_name
       HAVING ($3::boolean IS NOT TRUE OR count(*) FILTER (WHERE items.from_supplier) > 0)
        ORDER BY count(*) FILTER (WHERE items.from_supplier) DESC, count(*) DESC, c.item_category_name
        LIMIT $4`,
      { bind: [businessId, q.account_master_id ?? null, q.supplier_items_only ?? false, q.limit ?? 12], type: QueryTypes.SELECT },
    );
  }

  /**
   * "Batch verified": date rules, batch / expiry required on tracked items, short-dated stock, and lots already on
   * file with the same batch (their expiry, MRP, supplier and stock). Same checks as the bill preview, for one line.
   */
  async batchCheck(businessId: string, q: BatchCheckQueryDto) {
    const [result] = await checkReceiptBatches(
      this.sequelize,
      businessId,
      q.bill_date ?? todayIst(),
      [{ item_master_id: q.item_master_id, batch_no: q.batch_no, mfg_date: q.mfg_date, expiry_date: q.expiry_date, item_child_mrp: q.item_child_mrp }],
      q.location_master_id ?? null,
    );

    if (result.issues.some((i) => i.code === 'ITEM_NOT_FOUND')) throw new NotFoundException({ message: 'Item not found', details: { code: 'ITEM_NOT_FOUND' } });

    return result;
  }

  // ------------------------------------------------------------------ import PO / GRN

  /** "Import PO / GRN": the supplier's posted GRNs not yet billed and posted POs with quantity still to bill. */
  async importSources(businessId: string, supplierId: string) {
    await this.accounts.getSupplier(businessId, supplierId);

    const [challans, orders] = await Promise.all([
      this.sequelize.query(
        `SELECT c.id AS purchase_challan_register_id, c.purchase_challan_no, c.purchase_challan_date, c.location_master_id, c.stock_posted,
                c.purchase_order_register_id, o.purchase_order_no, c.net_amount,
                (SELECT count(*)::int FROM purchasemgmt.purchase_challan_register_details d WHERE d.business_id = c.business_id AND d.purchase_challan_register_id = c.id) AS line_count
           FROM purchasemgmt.purchase_challan_register c
           LEFT JOIN purchasemgmt.purchase_order_register o ON o.business_id = c.business_id AND o.id = c.purchase_order_register_id
          WHERE c.business_id = $1 AND c.account_master_id = $2 AND c.status = 'posted'
            AND NOT EXISTS (SELECT 1 FROM purchasemgmt.purchase_invoice_register i
                             WHERE i.business_id = c.business_id AND i.purchase_challan_register_id = c.id AND i.status <> 'cancelled')
          ORDER BY c.purchase_challan_date, c.purchase_challan_register_code`,
        { bind: [businessId, supplierId], type: QueryTypes.SELECT },
      ),
      this.sequelize.query<{ ordered_qty: string; billed_qty: string } & Row>(
        `SELECT o.id AS purchase_order_register_id, o.purchase_order_no, o.purchase_order_date, o.expected_date, o.location_master_id, o.net_amount,
                (SELECT COALESCE(sum(d.item_child_qty), 0) FROM purchasemgmt.purchase_order_register_details d
                  WHERE d.business_id = o.business_id AND d.purchase_order_register_id = o.id) AS ordered_qty,
                (SELECT COALESCE(sum(d.item_child_qty), 0) FROM purchasemgmt.purchase_invoice_register_details d
                   JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = d.business_id AND i.id = d.purchase_invoice_register_id
                  WHERE i.business_id = o.business_id AND i.purchase_order_register_id = o.id AND i.status <> 'cancelled') AS billed_qty
           FROM purchasemgmt.purchase_order_register o
          WHERE o.business_id = $1 AND o.account_master_id = $2 AND o.status = 'posted'
          ORDER BY o.purchase_order_date, o.purchase_order_register_code`,
        { bind: [businessId, supplierId], type: QueryTypes.SELECT },
      ),
    ]);

    return {
      challans,
      orders: orders
        .map((o) => ({ ...o, pending_qty: qty(Decimal.max(0, D(o.ordered_qty).minus(o.billed_qty))) }))
        .filter((o) => D(o.pending_qty).gt(0)),
    };
  }

  /**
   * Invoice lines ready to put in the grid from a GRN (linked line by line; lots carried over when the GRN moved
   * stock) or from a PO (quantity still to bill per item, not linked line by line). The header part goes on the
   * invoice body as purchase_challan_register_id / purchase_order_register_id.
   */
  async importLines(businessId: string, q: ImportLinesQueryDto) {
    if (!!q.purchase_challan_register_id === !!q.purchase_order_register_id) {
      throw new BadRequestException({ message: 'Send exactly one of purchase_challan_register_id or purchase_order_register_id', details: { code: 'IMPORT_SOURCE_REQUIRED' } });
    }

    return q.purchase_challan_register_id ? this.challanLines(businessId, q.purchase_challan_register_id) : this.orderLines(businessId, q.purchase_order_register_id!);
  }

  private async challanLines(businessId: string, challanId: string) {
    const [header] = await this.sequelize.query<{ status: string; stock_posted: boolean } & Row>(
      `SELECT id AS purchase_challan_register_id, purchase_order_register_id, account_master_id, location_master_id, purchase_challan_no,
              purchase_challan_date, status, stock_posted
         FROM purchasemgmt.purchase_challan_register WHERE business_id = $1 AND id = $2`,
      { bind: [businessId, challanId], type: QueryTypes.SELECT },
    );

    if (!header) throw new NotFoundException({ message: 'Purchase challan not found', details: { code: 'LINKED_DOCUMENT_NOT_FOUND' } });
    if (header.status !== 'posted') throw new BadRequestException({ message: 'Only posted challans can be billed', details: { code: 'LINKED_DOCUMENT_NOT_POSTED' } });

    const lines = await this.sequelize.query(
      `SELECT d.id AS purchase_challan_register_details_id, d.item_master_id, d.item_barcode, d.item_child_qty, d.item_child_free_qty,
              d.item_child_purchase_rate, d.item_child_mrp, d.item_child_sales_rate, d.discount_pct, d.item_tax_master_id,
              d.batch_no, d.mfg_date, d.expiry_date, CASE WHEN $3 THEN d.item_child_barcode_id END AS item_child_barcode_id, d.is_consignment,
              im.item_name, h.item_hsn, d.gst_rate, u.item_unit_name, d.taxable_value, d.line_total
         FROM purchasemgmt.purchase_challan_register_details d
         JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
         LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
         LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
        WHERE d.business_id = $1 AND d.purchase_challan_register_id = $2
        ORDER BY d.line_no`,
      { bind: [businessId, challanId, header.stock_posted], type: QueryTypes.SELECT },
    );
    const { status: _status, ...rest } = header;

    return { source: 'challan' as const, header: rest, lines };
  }

  private async orderLines(businessId: string, orderId: string) {
    const [header] = await this.sequelize.query<{ status: string } & Row>(
      `SELECT id AS purchase_order_register_id, account_master_id, location_master_id, purchase_order_no, purchase_order_date, status
         FROM purchasemgmt.purchase_order_register WHERE business_id = $1 AND id = $2`,
      { bind: [businessId, orderId], type: QueryTypes.SELECT },
    );

    if (!header) throw new NotFoundException({ message: 'Purchase order not found', details: { code: 'LINKED_DOCUMENT_NOT_FOUND' } });
    if (header.status !== 'posted') throw new BadRequestException({ message: 'Only posted orders can be billed', details: { code: 'LINKED_DOCUMENT_NOT_POSTED' } });

    const [lines, billed] = await Promise.all([
      this.sequelize.query<{ item_master_id: string; item_child_qty: string } & Row>(
        `SELECT d.item_master_id, d.item_barcode, d.item_child_qty, d.item_child_free_qty, d.item_child_purchase_rate, d.item_child_mrp,
                d.item_child_sales_rate, d.discount_pct, d.item_tax_master_id, im.item_name, h.item_hsn, d.gst_rate, u.item_unit_name
           FROM purchasemgmt.purchase_order_register_details d
           JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
           LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
           LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
          WHERE d.business_id = $1 AND d.purchase_order_register_id = $2
          ORDER BY d.line_no`,
        { bind: [businessId, orderId], type: QueryTypes.SELECT },
      ),
      this.sequelize.query<{ item_master_id: string; qty: string }>(
        `SELECT d.item_master_id, sum(d.item_child_qty) AS qty
           FROM purchasemgmt.purchase_invoice_register_details d
           JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = d.business_id AND i.id = d.purchase_invoice_register_id
          WHERE i.business_id = $1 AND i.purchase_order_register_id = $2 AND i.status <> 'cancelled'
          GROUP BY d.item_master_id`,
        { bind: [businessId, orderId], type: QueryTypes.SELECT },
      ),
    ]);
    // Already-billed quantity is taken off the PO lines of the same item in order.
    const left = new Map(billed.map((b) => [b.item_master_id, D(b.qty)]));
    const pending = [];

    for (const line of lines) {
      const already = left.get(line.item_master_id) ?? new Decimal(0);
      const take = Decimal.min(already, line.item_child_qty);
      const rest = D(line.item_child_qty).minus(take);

      left.set(line.item_master_id, already.minus(take));
      if (rest.gt(0)) pending.push({ ...line, ordered_qty: line.item_child_qty, item_child_qty: qty(rest) });
    }

    const { status: _status, ...rest } = header;

    return { source: 'order' as const, header: rest, lines: pending };
  }

  /** Purchase rows for the grid: ITEM_SELECT + `where` (filters from $6), with stock status and current tiers. */
  async itemRows(businessId: string, supplierId: string | null, locationId: string | null, limit: number, where: string, extra: unknown[]): Promise<PurchaseItemRow[]> {
    const rows = await this.sequelize.query<Omit<PurchaseItemRow, 'stock_status' | 'price_tiers'>>(
      `${ITEM_SELECT} ${where}
       ORDER BY (ls.item_child_purchase_rate IS NULL), im.item_name
       LIMIT $4 OFFSET $5`,
      { bind: [businessId, supplierId, locationId, limit, 0, ...extra], type: QueryTypes.SELECT },
    );
    const tiers = await loadTiers(this.sequelize, businessId, rows.map((r) => r.item_master_id));

    return rows.map((r) => ({
      ...r,
      stock_status: stockStatus(r.stock_qty, r.reorder_min_qty),
      price_tiers: (tiers.get(r.item_master_id) ?? []).map((t) => priceTier(t, r.item_default_mrp)),
    }));
  }
}
