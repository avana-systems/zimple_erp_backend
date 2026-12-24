import { BadRequestException, ConflictException, Injectable, NotFoundException, StreamableFile } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { peekDocNo, salesDocYear } from '../../../common/utils/doc-number.util';
import { assertDocumentStatus, DocumentStatus, todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, money, qty } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { loadTiers, priceTier } from '../../inventorymgmt/item-price-tier/item-price-tier.util';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { orderLineFulfilmentSql } from '../sales-document/order-fulfilment.util';
import { addDays, csvFile, pctChange, previousPeriod } from '../../../common/utils/register.util';
import { AdvanceHolder, NON_CASH_MOPS, SalesAdvanceService } from '../sales-document/sales-advance.service';
import { SalesContextService, SalesSettingRow } from '../sales-document/sales-context.service';
import { HOLD_RESERVATION_DAYS, SalesDocumentInput, SalesDocumentService, SalesDocWarning, taxSummary } from '../sales-document/sales-document.service';
import { PosService } from '../sales-register/pos.service';
import {
  ImportQuotationQueryDto,
  OrderRegisterFilterDto,
  OrderRegisterQueryDto,
  PopularItemsQueryDto,
  PreviewSalesOrderRegisterDto,
  RefundSalesOrderAdvanceDto,
  SalesOrderAdvanceDto,
  SalesOrderAvailabilityQueryDto,
  SalesOrderContextQueryDto,
} from './sales-order-register.dto';

type Row = Record<string, unknown>;

const bad = (message: string, code: string, extra: Row = {}) => new BadRequestException({ message, details: { code, ...extra } });

const EXPORT_LIMIT = 10_000;
const PRINT_LIMIT = 2_000;

const LIFECYCLE_LABEL: Record<string, string> = {
  held: 'Held',
  pending: 'Pending',
  partially_dispatched: 'Partially Dispatched',
  dispatched: 'Dispatched',
  partially_invoiced: 'Partially Invoiced',
  invoiced: 'Invoiced',
  cancelled: 'Cancelled',
};

/** Per-line fulfilment row (order-fulfilment.util). */
interface OrderLineFulfilment {
  order_line_id: string;
  line_no: number;
  item_master_id: string;
  item_qty: string;
  item_row_total: string;
  billed_qty: string;
  delivered_qty: string;
}

/** "Credit Avail." panel for a customer. */
export interface OrderCreditPanel {
  allow_credit: boolean;
  credit_limit: string | null;
  /** Posted bills not yet paid. */
  outstanding: string;
  /** Other confirmed orders not yet invoiced, less their unadjusted advances. */
  open_orders: string;
  /** limit − outstanding − open orders (null = no limit). */
  available: string | null;
  /** This order's value still to be paid (total − advances). */
  this_order: string;
  available_after_order: string | null;
  exceeds_limit: boolean;
}

/**
 * Sales orders (SRD 3.09-3.10) on the shared sales document engine, plus the New Sales Order screen: context,
 * Order Summary preview with stock and tier pricing, Import Quotation, advances, credit panel, print and the
 * invoice hand-off to the POS bill.
 */
@Injectable()
export class SalesOrderRegisterService extends SalesDocumentService {
  protected readonly type = 'sales_order' as const;

  constructor(
    sales: SalesContextService,
    context: PostingContextService,
    posting: StockPostingService,
    sequelize: Sequelize,
    private readonly pos: PosService,
    private readonly advances: SalesAdvanceService,
  ) {
    super(sales, context, posting, sequelize);
  }

  // ---------------------------------------------------------------- engine hooks

  protected override applyDefaults(dto: SalesDocumentInput & Row, _settings: SalesSettingRow, date: string): void {
    if (dto.expected_delivery_date && (dto.expected_delivery_date as string) < date) {
      throw bad('Expected delivery cannot be before the order date', 'INVALID_DATE', { field: 'expected_delivery_date' });
    }
    if (dto.customer_po_date && (dto.customer_po_date as string) > date) {
      throw bad('Customer PO date cannot be after the order date', 'INVALID_DATE', { field: 'customer_po_date' });
    }
  }

  /** Links an imported quotation (create), keeps advances within the order value, records an advance sent with the save. */
  protected override async afterSave(auth: BusinessAuthUser, id: string, existing: Row | null, dto: SalesDocumentInput & Row, t: Transaction): Promise<void> {
    const quotationId = dto.source_quotation_id as string | undefined;

    if (quotationId) {
      if (existing && existing.source_doc_id !== quotationId) {
        throw bad('The quotation of an order cannot be changed; cancel the draft and import again', 'SOURCE_LOCKED', { field: 'source_quotation_id' });
      }
      if (!existing) await this.linkQuotation(auth, id, quotationId, dto, t);
    }

    const [h] = await this.sequelize.query<{ total_amount: string; advance_balance: string }>(
      `SELECT h.total_amount, COALESCE((SELECT sum(a.amount - a.adjusted_amount - a.refunded_amount) FROM salesmgmt.sales_order_advance a
                                         WHERE a.business_id = h.business_id AND a.sales_order_register_id = h.id), 0)::text AS advance_balance
         FROM salesmgmt.sales_order_register h WHERE h.business_id = $1 AND h.id = $2`,
      { bind: [auth.businessId, id], type: QueryTypes.SELECT, transaction: t },
    );

    if (D(h.advance_balance).gt(h.total_amount)) {
      throw bad(`Advances (${money(h.advance_balance)}) exceed the order total (${money(h.total_amount)}); refund the excess first`, 'ADVANCE_EXCEEDS_TOTAL');
    }
    if (dto.advance) await this.recordAdvanceInTransaction(auth, id, dto.advance as SalesOrderAdvanceDto, t);
  }

  /** An order holding advance money cannot be cancelled until it is refunded. */
  protected override async beforeCancel(auth: BusinessAuthUser, h: Row, t: Transaction): Promise<void> {
    const balance = await this.advanceBalance(auth.businessId, h.id as string, t);

    if (balance.gt(0)) {
      throw new ConflictException({ message: `Refund the advance of ${money(balance)} before cancelling the order`, details: { code: 'ADVANCE_OUTSTANDING', advance_balance: money(balance) } });
    }
  }

  /** Confirming over the customer's credit limit is allowed (nothing is billed yet) but reported. */
  protected override async afterPost(auth: BusinessAuthUser, h: Row, t: Transaction): Promise<SalesDocWarning[]> {
    if (!h.customer_master_id) return [];

    const due = D(h.total_amount as string).minus(await this.advanceBalance(auth.businessId, h.id as string, t));
    const credit = await this.creditPanel(auth.businessId, h.customer_master_id as string, h.id as string, money(due), t);

    return credit.exceeds_limit
      ? [{ code: 'CREDIT_LIMIT_EXCEEDED', message: `Order takes the customer past the credit limit ${credit.credit_limit} (available ${credit.available})`, ...credit }]
      : [];
  }

  // ---------------------------------------------------------------- entry screen

  /**
   * Header of a new order: number it will get (SO/26-27/00318), date, FY + quarter, location GSTIN and whether it is
   * live, e-invoice link, the signed-in person and role, pricing rules, payment modes and counters for "Advance Recd",
   * held / open / due-today order badges, and with customer_master_id the customer card and Credit Avail. panel.
   * Problems (FY closed, day closed for advances) come back as blockers, not errors.
   */
  async entryContext(auth: BusinessAuthUser, q: SalesOrderContextQueryDto) {
    const businessId = auth.businessId;
    const settings = await this.sales.settings(businessId);
    const location = await this.context.location(businessId, q.location_master_id);
    const date = q.order_date ?? todayIst();
    const year = await this.context.yearFor(businessId, location.legal_entity_master_id, date);
    const customer = q.customer_master_id ? await this.customerCard(businessId, q.customer_master_id) : null;

    const [header, mops, counters, [badges]] = await Promise.all([
      this.pos.screenHeader(auth, location, date),
      this.sequelize.query<{ id: string; mop_name: string; mop_type: string }>(
        `SELECT id, mop_name, mop_type FROM accounts.mode_of_payment WHERE business_id = $1 AND is_active AND mop_type <> ALL($2::text[]) ORDER BY mop_code`,
        { bind: [businessId, NON_CASH_MOPS], type: QueryTypes.SELECT },
      ),
      this.sequelize.query<{ id: string; counter_master_code: number; counter_name: string; cashier_shift_id: string | null; cashier_shift_code: number | null }>(
        `SELECT c.id, c.counter_master_code, c.counter_name, s.id AS cashier_shift_id, s.cashier_shift_code
           FROM salesmgmt.counter_master c
           LEFT JOIN LATERAL (SELECT id, cashier_shift_code FROM salesmgmt.cashier_shift x
                               WHERE x.business_id = c.business_id AND x.counter_master_id = c.id AND x.status = 'open' ORDER BY x.opened_at DESC LIMIT 1) s ON true
          WHERE c.business_id = $1 AND c.location_master_id = $2 AND c.is_active ORDER BY c.counter_master_code`,
        { bind: [businessId, location.id], type: QueryTypes.SELECT },
      ),
      // open = confirmed and not fully invoiced (an order billed in parts stays open for its balance).
      this.orderTotals(businessId, { location_master_id: location.id }, `h.status IN ('draft', 'posted')`).then((t) => [
        { held_orders: Number(t.held_count), open_orders: Number(t.open_count), due_today: Number(t.due_today_count), overdue: Number(t.overdue_count) },
      ]),
    ]);
    const counter = q.counter_master_id ? counters.find((c) => c.id === q.counter_master_id) : undefined;

    if (q.counter_master_id && !counter) throw bad('Counter not found, inactive or at another location', 'COUNTER_NOT_FOUND', { field: 'counter_master_id' });

    const blockers = header.blockers.filter((b) => b.code !== 'DAY_CLOSED');
    // Advances are cash in today's shift; a closed day or a missing shift only stops the advance, not the order.
    const advanceBlockers = header.blockers.filter((b) => b.code === 'DAY_CLOSED');

    if (settings.require_open_shift && !counter) advanceBlockers.push({ code: 'COUNTER_REQUIRED', message: 'Pick a counter to take an advance: an open shift is required' });
    if (settings.require_open_shift && counter && !counter.cashier_shift_id) advanceBlockers.push({ code: 'SHIFT_NOT_OPEN', message: `No open shift on ${counter.counter_name}` });

    return {
      location: { id: location.id, location_name: location.location_name, state_code: location.state_code, gstin: location.gstin },
      financial_year: year.fy_label,
      order_num_preview: await peekDocNo(this.sequelize, 'salesmgmt.sales_order_register', businessId, year.id, this.cfg.prefix, salesDocYear(year.fy_label)),
      order_date: date,
      price_includes_tax: settings.price_includes_tax,
      max_line_discount_pct: settings.max_line_discount_pct,
      max_bill_discount_pct: settings.max_bill_discount_pct,
      round_off_to: settings.round_off_to,
      require_open_shift: settings.require_open_shift,
      /** Held (draft) orders reserve too; a hold lapses after hold_reservation_days or on the delivery day, whichever is sooner. */
      reserves_stock_on: 'save',
      hold_reservation_days: HOLD_RESERVATION_DAYS,
      /** App-shell strip: FY + quarter, GSTN Active, e-invoice link, operator with role. */
      header,
      payment_modes: mops.map((m) => ({ mode_of_payment_id: m.id, mop_name: m.mop_name, mop_type: m.mop_type })),
      counters: counters.map((c) => ({ counter_master_id: c.id, counter_master_code: c.counter_master_code, counter_name: c.counter_name, open_shift_id: c.cashier_shift_id, has_open_shift: !!c.cashier_shift_id })),
      badges,
      customer,
      credit: customer ? await this.creditPanel(businessId, customer.customer_master_id as string, null, '0') : null,
      can_confirm: blockers.length === 0,
      blockers,
      can_take_advance: advanceBlockers.length === 0,
      advance_blockers: advanceBlockers,
    };
  }

  /**
   * Order Summary (saves nothing): priced lines with tier applied, AVAIL. STOCK and shortfall per line, the item's
   * tiers, totals, GST by rate, advances (received + the one being entered), balance and the credit panel.
   */
  async previewOrder(auth: BusinessAuthUser, dto: PreviewSalesOrderRegisterDto) {
    const { order_id: orderId, ...input } = dto;
    const base = (await this.preview(auth, input as SalesDocumentInput)) as unknown as Row & { lines: Row[]; totals: Row };
    const enriched = await this.enrichLines(auth.businessId, dto.location_master_id, base.lines, orderId ?? null);
    const received = orderId ? await this.advanceBalance(auth.businessId, orderId) : D(0);
    const entering = D(dto.advance?.amount);
    const total = D(base.totals.total_amount as string);
    const advance = received.plus(entering);
    const blockers: { code: string; message: string }[] = [];

    if (advance.gt(total)) blockers.push({ code: 'ADVANCE_EXCEEDS_TOTAL', message: `Advance ${money(advance)} is more than the order total ${money(total)}` });

    return {
      ...base,
      customer_po_ref: dto.customer_po_ref ?? null,
      customer_po_date: dto.customer_po_date ?? null,
      source_quotation_id: dto.source_quotation_id ?? null,
      lines: enriched.lines,
      stock: enriched.summary,
      advance: { received: money(received), entering: money(entering), total: money(advance) },
      balance_after_advance: money(Decimal.max(total.minus(advance), 0)),
      credit: dto.customer_master_id ? await this.creditPanel(auth.businessId, dto.customer_master_id, orderId ?? null, money(total.minus(advance))) : null,
      blockers,
    };
  }

  /** AVAIL. STOCK and Tier Pricing of items at a location (for the item rows before pricing). */
  async itemAvailability(businessId: string, q: SalesOrderAvailabilityQueryDto) {
    await this.context.location(businessId, q.location_master_id);

    const [avail, tiers, items] = await Promise.all([
      this.sales.availability(businessId, q.location_master_id, q.item_ids, q.exclude_order_id ?? null),
      loadTiers(this.sequelize, businessId, q.item_ids),
      this.sequelize.query<Row>(
        `SELECT im.id, im.item_name, im.item_default_mrp, im.item_default_sales_rate, h.item_hsn, u.item_unit_name
           FROM inventorymgmt.item_master im
           LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
           LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
          WHERE im.business_id = $1 AND im.id = ANY($2::uuid[])`,
        { bind: [businessId, q.item_ids], type: QueryTypes.SELECT },
      ),
    ]);

    return items.map((im) => {
      const a = avail.get(im.id as string);

      return {
        item_master_id: im.id,
        item_name: im.item_name,
        item_hsn: im.item_hsn ?? null,
        item_unit_name: im.item_unit_name ?? null,
        mrp: im.item_default_mrp ? money(im.item_default_mrp as string) : null,
        default_sale_rate: im.item_default_sales_rate ? money(im.item_default_sales_rate as string) : null,
        on_hand: a?.on_hand ?? '0.000',
        reserved: a?.reserved ?? '0.000',
        available: a?.available ?? '0.000',
        low_stock: D(a?.available).lte(0),
        price_tiers: (tiers.get(im.id as string) ?? []).map((t) => priceTier(t, im.item_default_mrp as string | null)),
      };
    });
  }

  /**
   * Adds what the order screen needs to item rows from search / scan: AVAIL. STOCK (on hand − reserved by other
   * orders), reserved, the item's tiers ("3 Tiers") and the T1 rate. Rows keep every field they came with.
   */
  async withOrderStock<T extends Row>(businessId: string, locationId: string, rows: T[], excludeOrderId?: string): Promise<(T & Row)[]> {
    const ids = [...new Set(rows.map((r) => (r.item_master_id ?? (r.item as Row | undefined)?.id) as string).filter(Boolean))];
    const [avail, tiers] = await Promise.all([this.sales.availability(businessId, locationId, ids, excludeOrderId ?? null), loadTiers(this.sequelize, businessId, ids)]);

    return rows.map((r) => {
      const id = (r.item_master_id ?? (r.item as Row | undefined)?.id) as string;
      const a = avail.get(id);
      const mrp = (r.mrp ?? r.item_default_mrp ?? (r.item as Row | undefined)?.item_default_mrp ?? null) as string | null;
      const priced = (tiers.get(id) ?? []).map((t) => priceTier(t, mrp));

      return {
        ...r,
        reserved: a?.reserved ?? '0.000',
        available: a?.available ?? '0.000',
        price_tiers: priced,
        tier_count: priced.length,
      };
    });
  }

  /**
   * "Fast Pick / Popular Items": the location's most-ordered items (by how many posted bills and confirmed orders
   * carried them in the last `days`), then quick-pick items, then the rest by name, so a new business still sees a
   * list. Tabs are item categories with active items. Each tile: SKU, rate, MRP, AVAIL. STOCK and a low-stock flag
   * (at or below the location's reorder minimum, or nothing free when no minimum is set).
   */
  async popularItems(businessId: string, q: PopularItemsQueryDto) {
    await this.context.location(businessId, q.location_master_id);

    const days = q.days ?? 90;
    const limit = q.limit ?? 24;
    const since = new Date(Date.parse(`${todayIst()}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
    const popularity = `
      SELECT item_master_id, sum(docs)::int AS docs FROM (
        SELECT d.item_master_id, count(DISTINCT d.sales_register_id) AS docs
          FROM salesmgmt.sales_register s JOIN salesmgmt.sales_register_details d ON d.business_id = s.business_id AND d.sales_register_id = s.id
         WHERE s.business_id = $1 AND s.location_master_id = $2 AND s.status = 'posted' AND s.business_date >= $3::date GROUP BY 1
        UNION ALL
        SELECT d.item_master_id, count(DISTINCT d.sales_order_register_id)
          FROM salesmgmt.sales_order_register o JOIN salesmgmt.sales_order_register_details d ON d.business_id = o.business_id AND d.sales_order_register_id = o.id
         WHERE o.business_id = $1 AND o.location_master_id = $2 AND o.status = 'posted' AND o.order_date >= $3::date GROUP BY 1) x GROUP BY 1`;

    const [items, tabs] = await Promise.all([
      this.sequelize.query<Row & { item_master_id: string; reorder_min: string | null }>(
        `WITH pop AS (${popularity})
         SELECT im.id AS item_master_id, im.item_name, im.item_print_name, im.item_master_product_code AS sku, im.item_category_id, c.item_category_name,
                COALESCE(im.item_default_mrp, lot.item_child_mrp) AS mrp, COALESCE(im.item_default_sales_rate, lot.item_child_sales_rate) AS sale_rate, u.item_unit_name, h.item_hsn, t.item_tax_rate AS gst_rate,
                COALESCE(p.docs, 0) AS times_sold, rl.min_qty AS reorder_min,
                (SELECT i.storage_key FROM inventorymgmt.item_master_image i WHERE i.business_id = im.business_id AND i.item_master_id = im.id ORDER BY i.is_primary DESC, i.sort_order LIMIT 1) AS image_key
           FROM inventorymgmt.item_master im
           LEFT JOIN pop p ON p.item_master_id = im.id
           LEFT JOIN inventorymgmt.item_category c ON c.business_id = im.business_id AND c.id = im.item_category_id
           LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
           LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
           LEFT JOIN inventorymgmt.item_tax_master t ON t.business_id = im.business_id AND t.id = im.item_tax_master_id
           LEFT JOIN inventorymgmt.item_reorder_level rl ON rl.business_id = im.business_id AND rl.item_master_id = im.id AND rl.location_master_id = $2
           -- Items priced per lot: the newest lot with a rate, preferring one in stock here (as the POS fast-pick panel does).
           LEFT JOIN LATERAL (SELECT c.item_child_mrp, c.item_child_sales_rate FROM inventorymgmt.item_child_barcode c
                                LEFT JOIN inventorymgmt.stock_register r ON r.business_id = c.business_id AND r.item_child_barcode_id = c.id AND r.location_master_id = $2
                               WHERE c.business_id = im.business_id AND c.item_master_id = im.id AND c.item_child_sales_rate IS NOT NULL
                               ORDER BY (COALESCE(r.item_qty, 0) > 0) DESC, c.created_at DESC LIMIT 1) lot ON im.item_default_sales_rate IS NULL OR im.item_default_mrp IS NULL
          WHERE im.business_id = $1 AND im.is_active AND ($4::uuid IS NULL OR im.item_category_id = $4)
          ORDER BY COALESCE(p.docs, 0) DESC, im.item_is_quick_pick DESC, im.item_quick_pick_sort NULLS LAST, im.item_name
          LIMIT $5`,
        { bind: [businessId, q.location_master_id, since, q.item_category_id ?? null, limit], type: QueryTypes.SELECT },
      ),
      this.sequelize.query<{ item_category_id: string; label: string; items: number }>(
        `WITH pop AS (${popularity})
         SELECT c.id AS item_category_id, c.item_category_name AS label, count(im.id)::int AS items
           FROM inventorymgmt.item_category c
           JOIN inventorymgmt.item_master im ON im.business_id = c.business_id AND im.item_category_id = c.id AND im.is_active
           LEFT JOIN pop p ON p.item_master_id = im.id
          WHERE c.business_id = $1 AND c.is_active
          GROUP BY c.id, c.item_category_name
          ORDER BY COALESCE(sum(p.docs), 0) DESC, c.item_category_name`,
        { bind: [businessId, q.location_master_id, since], type: QueryTypes.SELECT },
      ),
    ]);
    const withStock = await this.withOrderStock(businessId, q.location_master_id, items);
    const total = tabs.reduce((acc, t) => acc + t.items, 0);

    return {
      days,
      tabs: [{ item_category_id: null, label: 'All Items', items: total }, ...tabs],
      items: withStock.map(({ reorder_min, ...i }) => {
        const free = D(i.available as string);
        const min = reorder_min ? D(reorder_min) : null;

        return {
          ...i,
          mrp: i.mrp ? money(i.mrp as string) : null,
          sale_rate: i.sale_rate ? money(i.sale_rate as string) : null,
          reorder_min: min ? min.toFixed(3) : null,
          out_of_stock: free.lte(0),
          low_stock: min ? free.lte(min) : free.lte(0),
        };
      }),
    };
  }

  // ---------------------------------------------------------------- import quotation

  /** Quotations that can become an order: posted, not converted, still valid; newest first. */
  async importableQuotations(businessId: string, q: ImportQuotationQueryDto) {
    return this.sequelize.query<Row>(
      `SELECT h.id, h.quotation_num, h.quotation_date, h.valid_until, h.reference_no, h.customer_master_id, h.customer_name, h.customer_gstin,
              h.location_master_id, h.total_amount, (SELECT count(*)::int FROM salesmgmt.sales_quotation_register_details d
                                                      WHERE d.business_id = h.business_id AND d.sales_quotation_register_id = h.id) AS item_count
         FROM salesmgmt.sales_quotation_register h
        WHERE h.business_id = $1 AND h.status = 'posted' AND h.converted_doc_id IS NULL
          AND (h.valid_until IS NULL OR h.valid_until >= $2::date)
          AND ($3::uuid IS NULL OR h.customer_master_id = $3) AND ($4::uuid IS NULL OR h.location_master_id = $4)
          AND ($5::text IS NULL OR h.quotation_num ILIKE $5 OR h.customer_name ILIKE $5 OR h.reference_no ILIKE $5)
        ORDER BY h.quotation_date DESC, h.sales_quotation_register_code DESC LIMIT 50`,
      { bind: [businessId, todayIst(), q.customer_master_id ?? null, q.location_master_id ?? null, q.search ? `%${q.search}%` : null], type: QueryTypes.SELECT },
    );
  }

  /** A quotation as a new-order body: send it back (edited) to POST /sales-orders; source_quotation_id links it. */
  async quotationForImport(businessId: string, quotationId: string) {
    const h = await this.loadQuotation(businessId, quotationId);
    const lines = await this.sequelize.query<Row>(
      `SELECT d.id, d.item_master_id, d.item_child_barcode_id, d.item_qty, d.item_sale_rate, d.discount_pct, d.item_tax_master_id, im.item_name
         FROM salesmgmt.sales_quotation_register_details d
         JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
        WHERE d.business_id = $1 AND d.sales_quotation_register_id = $2 ORDER BY d.line_no`,
      { bind: [businessId, quotationId], type: QueryTypes.SELECT },
    );

    return {
      source_quotation_id: h.id,
      quotation_num: h.quotation_num,
      location_master_id: h.location_master_id,
      customer_master_id: h.customer_master_id,
      customer_name: h.customer_name,
      customer_po_ref: h.reference_no ?? undefined,
      sales_agent_master_id: h.sales_agent_master_id ?? undefined,
      other_charges: D(h.other_charges as string).gt(0) ? money(h.other_charges as string) : undefined,
      other_discounts: D(h.other_discounts as string).gt(0) ? money(h.other_discounts as string) : undefined,
      comments: h.comments ?? undefined,
      // Quoted rates are kept: the quote is what the customer accepted.
      lines: lines.map((l) => ({
        item_master_id: l.item_master_id,
        item_name: l.item_name,
        item_qty: qty(l.item_qty as string),
        item_sale_rate: money(l.item_sale_rate as string),
        discount_pct: D(l.discount_pct as string).gt(0) ? D(l.discount_pct as string).toFixed(4) : undefined,
        item_tax_master_id: l.item_tax_master_id ?? undefined,
        source_line_id: l.id,
      })),
    };
  }

  private async loadQuotation(businessId: string, id: string, t?: Transaction) {
    const [h] = await this.sequelize.query<Row>(`SELECT * FROM salesmgmt.sales_quotation_register WHERE business_id = $1 AND id = $2${t ? ' FOR UPDATE' : ''}`, {
      bind: [businessId, id],
      type: QueryTypes.SELECT,
      transaction: t,
    });

    if (!h) throw new NotFoundException({ message: 'Quotation not found', details: { code: 'QUOTATION_NOT_FOUND' } });
    if (h.status !== 'posted') throw bad('Only a posted quotation can be imported', 'LINKED_DOCUMENT_NOT_POSTED');
    if (h.converted_doc_id) throw new ConflictException({ message: `Quotation ${h.quotation_num} is already converted`, details: { code: 'ALREADY_CONVERTED', converted_doc_type: h.converted_doc_type } });
    if (h.valid_until && (h.valid_until as string) < todayIst()) throw bad(`Quotation ${h.quotation_num} expired on ${h.valid_until}; renew it first`, 'QUOTATION_EXPIRED');

    return h;
  }

  private async linkQuotation(auth: BusinessAuthUser, orderId: string, quotationId: string, dto: SalesDocumentInput & Row, t: Transaction) {
    const q = await this.loadQuotation(auth.businessId, quotationId, t);

    if (q.location_master_id !== dto.location_master_id) throw bad('The quotation belongs to another location', 'LOCATION_MISMATCH');
    if (q.customer_master_id && q.customer_master_id !== dto.customer_master_id) throw bad('The quotation is for another customer', 'CUSTOMER_MISMATCH');

    const lineIds = dto.lines.map((l) => l.source_line_id).filter((x): x is string => !!x);

    if (lineIds.length) {
      const [{ n }] = await this.sequelize.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM salesmgmt.sales_quotation_register_details WHERE business_id = $1 AND sales_quotation_register_id = $2 AND id = ANY($3::uuid[])`,
        { bind: [auth.businessId, quotationId, lineIds], type: QueryTypes.SELECT, transaction: t },
      );

      if (n !== new Set(lineIds).size) throw bad('A line references a line of another document', 'SOURCE_LINE_MISMATCH');
    }

    await this.sequelize.query(
      `UPDATE salesmgmt.sales_order_register SET source_doc_type = 'sales_quotation', source_doc_id = $3, updated_at = now() WHERE business_id = $1 AND id = $2`,
      { bind: [auth.businessId, orderId, quotationId], transaction: t },
    );
    await this.sequelize.query(
      `UPDATE salesmgmt.sales_quotation_register SET converted_doc_type = 'sales_order', converted_doc_id = $3, updated_at = now() WHERE business_id = $1 AND id = $2`,
      { bind: [auth.businessId, quotationId, orderId], transaction: t },
    );
  }

  // ---------------------------------------------------------------- advances (SalesAdvanceService; the order is the holder)

  private holder(orderId: string): AdvanceHolder {
    return { orderId, proformaId: null };
  }

  async listAdvances(businessId: string, orderId: string) {
    await this.header(businessId, orderId);

    return this.advances.list(businessId, this.holder(orderId));
  }

  async recordAdvance(auth: BusinessAuthUser, orderId: string, dto: SalesOrderAdvanceDto) {
    await this.sequelize.transaction((t) => this.recordAdvanceInTransaction(auth, orderId, dto, t));

    return this.listAdvances(auth.businessId, orderId);
  }

  /** Receipt ADV/<FY>/<n> against a draft or confirmed order not yet invoiced; advances together may not exceed the order total. */
  private async recordAdvanceInTransaction(auth: BusinessAuthUser, orderId: string, dto: SalesOrderAdvanceDto, t: Transaction) {
    const h = await this.header(auth.businessId, orderId, t);

    await this.advances.record(
      auth,
      this.holder(orderId),
      {
        label: this.cfg.label,
        status: h.status as string,
        converted_doc_type: (h.converted_doc_type as string | null) ?? null,
        customer_master_id: (h.customer_master_id as string | null) ?? null,
        location_master_id: h.location_master_id as string,
        limit_total: h.total_amount as string,
      },
      dto,
      t,
    );
  }

  /** Pays back the unadjusted balance of an advance (out of the counter's open shift). */
  async refundAdvance(auth: BusinessAuthUser, orderId: string, advanceId: string, dto: RefundSalesOrderAdvanceDto) {
    await this.sequelize.transaction(async (t) => {
      const h = await this.header(auth.businessId, orderId, t);

      await this.advances.refund(auth, this.holder(orderId), advanceId, dto, h.location_master_id as string, t);
    });

    return this.listAdvances(auth.businessId, orderId);
  }

  private advanceBalance(businessId: string, orderId: string, t?: Transaction): Promise<Decimal> {
    return this.advances.balance(businessId, this.holder(orderId), t);
  }

  // ---------------------------------------------------------------- Sales Order Register & Fulfillment Tracker

  /** Register rows: SO no / date, customer + PO ref + GSTIN, due delivery, items / qty, total, fulfilment status, actions. */
  register(businessId: string, q: OrderRegisterQueryDto) {
    const { sql, bind } = this.orderRegisterSql(businessId, q, q.status);

    return sqlPage(this.sequelize, sql, bind, 'r.order_date DESC, r.sales_order_register_code DESC', q.page, q.pageSize);
  }

  /**
   * Tiles: ACTIVE SALES ORDERS (confirmed) and TOTAL ORDER BOOK VALUE with change vs the previous period; Pending
   * Dispatch (nothing out yet) / Dispatched (challan, not billed) / Partial Invoiced / Completed; Unbilled Backlog
   * (value of the qty not yet invoiced) and Advance Received (less refunds). Held and cancelled are counted apart.
   */
  async summary(businessId: string, q: OrderRegisterFilterDto) {
    const range = this.period(q);
    const current = await this.orderTotals(businessId, { ...q, ...range, period: undefined });
    const prevPeriod = range.from && range.to ? previousPeriod(range.from, range.to) : null;
    const previous = prevPeriod ? await this.orderTotals(businessId, { ...q, ...prevPeriod, period: undefined }) : null;
    const n = (k: string) => Number(current[k]);

    return {
      period: { from: range.from ?? null, to: range.to ?? null },
      active_orders: n('active_count'),
      active_orders_change_pct: previous ? pctChange(current.active_count as number, previous.active_count as number) : null,
      order_book_value: money(current.order_book_value as string),
      order_book_value_change_pct: previous ? pctChange(current.order_book_value as string, previous.order_book_value as string) : null,
      pending_dispatch_count: n('pending_count'),
      dispatched_count: n('dispatched_count'),
      partially_invoiced_count: n('partially_invoiced_count'),
      completed_count: n('completed_count'),
      overdue_count: n('overdue_count'),
      due_today_count: n('due_today_count'),
      held_count: n('held_count'),
      cancelled_count: n('cancelled_count'),
      unbilled_backlog: money(current.unbilled_backlog as string),
      invoiced_value: money(D(current.order_book_value as string).minus(current.unbilled_backlog as string)),
      advance_received: money(current.advance_received as string),
      advance_balance: money(current.advance_balance as string),
      previous_period: prevPeriod,
    };
  }

  /** "Export Excel": the filtered register as CSV (opens in Excel). */
  async exportCsv(businessId: string, q: OrderRegisterQueryDto): Promise<StreamableFile> {
    const rows = await this.allOrderRows(businessId, q, EXPORT_LIMIT);
    const range = this.period(q);
    const nums = (v: unknown, k: string) => ((v as Row[] | null) ?? []).map((x) => x[k]).join(' ');

    return csvFile(
      ['SO No', 'SO Date', 'Customer', 'GSTIN', 'PO Ref', 'Due Delivery', 'Items', 'Ordered Qty', 'Invoiced Qty', 'Order Total', 'Unbilled Value', 'Advance Paid', 'Status', 'Invoices', 'Challans', 'Overdue'],
      rows.map((r) => [
        r.order_num, r.order_date, r.customer_name, r.customer_gstin, r.customer_po_ref, r.due_date, r.item_count, r.ordered_qty, r.billed_qty, r.total_amount,
        r.unbilled_value, r.advance_paid, r.status_label, nums(r.invoices, 'bill_num'), nums(r.challans, 'challan_num'), r.overdue ? 'Yes' : '',
      ]),
      `sales-order-register-${range.from ?? 'all'}-${range.to ?? todayIst()}.csv`,
    );
  }

  /** "Print Register": business header, the filtered rows and their totals. */
  async registerPrint(businessId: string, q: OrderRegisterQueryDto) {
    const rows = await this.allOrderRows(businessId, q, PRINT_LIMIT);
    const range = this.period(q);
    const sum = (k: string) => money(rows.reduce((acc, r) => acc.plus(r[k] as string), D(0)));

    return {
      seller: await this.seller(businessId, q.location_master_id ?? null),
      filters: { ...range, status: q.status ?? null, customer_master_id: q.customer_master_id ?? null, search: q.search ?? null },
      rows,
      totals: { count: rows.length, total_amount: sum('total_amount'), unbilled_value: sum('unbilled_value'), advance_paid: sum('advance_paid') },
      truncated: rows.length === PRINT_LIMIT,
      generated_at: new Date().toISOString(),
    };
  }

  /** Today / This Week (Mon–Sun) / This Month in IST, else from / to as given. */
  private period(q: OrderRegisterFilterDto): { from?: string; to?: string } {
    const today = todayIst();

    if (q.period === 'today') return { from: today, to: today };
    if (q.period === 'this_week') {
      const from = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));

      return { from, to: addDays(from, 6) };
    }
    if (q.period === 'this_month') {
      const next = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 1)).toISOString().slice(0, 10);

      return { from: `${today.slice(0, 8)}01`, to: addDays(next, -1) };
    }

    return { from: q.from, to: q.to };
  }

  private async seller(businessId: string, locationId: string | null) {
    const [seller] = await this.sequelize.query<Row>(
      `SELECT b.business_name, l.location_name, l.address, l.city, l.pin, l.state_code, l.phone, g.gstin
         FROM mastercreations.business_master b
         LEFT JOIN mastercreations.location_master l ON l.business_id = b.id AND l.id = $2
         LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
        WHERE b.id = $1`,
      { bind: [businessId, locationId], type: QueryTypes.SELECT },
    );

    return seller;
  }

  /**
   * One register row per order, with fulfilment from the bills / challans made from it (order-fulfilment.util):
   * ordered / invoiced / delivered qty, unbilled value (the order total in proportion to the line value not yet
   * invoiced), invoices and challans, advances. can_invoice = a bill can still be made from it (in parts too);
   * can_dispatch = a delivery challan can be made from it. $1 business, $2 today (IST).
   */
  private orderRegisterSql(businessId: string, q: OrderRegisterFilterDto, status?: string, id?: string, extra?: string) {
    const range = this.period(q);
    const w = new SqlWhere('h.business_id = $1', businessId, todayIst())
      .add('h.location_master_id = ?', q.location_master_id)
      .add('h.customer_master_id = ?', q.customer_master_id)
      .add('h.sales_agent_master_id = ?', q.sales_agent_master_id)
      .add('h.order_date >= ?::date', range.from)
      .add('h.order_date <= ?::date', range.to)
      .add('(h.order_num ILIKE ? OR h.customer_name ILIKE ? OR h.customer_gstin ILIKE ? OR h.customer_po_ref ILIKE ? OR cm.customer_phone ILIKE ?)', q.search ? `%${q.search.trim()}%` : undefined)
      .add('h.id = ?', id);
    const outer: string[] = [];

    if (extra) w.raw(extra);
    if (status === 'draft' || status === 'held') outer.push(`r.lifecycle_status = 'held'`);
    else if (status === 'posted') outer.push(`r.status = 'posted'`);
    else if (status === 'open') outer.push(`r.status = 'posted' AND r.lifecycle_status <> 'invoiced'`);
    else if (status === 'pending_dispatch') outer.push(`r.lifecycle_status = 'pending'`);
    else if (status === 'overdue') outer.push('r.overdue');
    else if (status === 'due_today') outer.push('r.due_today');
    else if (status) {
      w.bind.push(status);
      outer.push(`r.lifecycle_status = $${w.bind.length}`);
    }

    const labels = Object.entries(LIFECYCLE_LABEL).map(([k, v]) => `WHEN '${k}' THEN '${v}'`).join(' ');
    const fromOrder = (table: string) => `SELECT d.id FROM salesmgmt.${table} d WHERE d.business_id = h.business_id AND d.source_doc_type = 'sales_order' AND d.source_doc_id = h.id`;
    const sql = `SELECT r.*, CASE r.lifecycle_status ${labels} END AS status_label,
             (r.status = 'posted' AND r.open_for_billing AND r.billed_qty < r.ordered_qty) AS can_invoice,
             (r.status = 'posted' AND r.converted_doc_id IS NULL) AS can_dispatch
        FROM (
          SELECT x.*,
                 CASE
                   WHEN x.status = 'draft' THEN 'held'
                   WHEN x.status = 'cancelled' THEN 'cancelled'
                   WHEN x.ordered_qty > 0 AND x.billed_qty >= x.ordered_qty THEN 'invoiced'
                   WHEN x.billed_qty > 0 THEN 'partially_invoiced'
                   WHEN x.ordered_qty > 0 AND x.delivered_qty >= x.ordered_qty THEN 'dispatched'
                   WHEN x.delivered_qty > 0 THEN 'partially_dispatched'
                   ELSE 'pending'
                 END AS lifecycle_status,
                 (x.status = 'posted' AND x.billed_qty < x.ordered_qty AND x.due_date < $2::date) AS overdue,
                 (x.status = 'posted' AND x.billed_qty < x.ordered_qty AND x.due_date = $2::date) AS due_today,
                 (x.due_date - $2::date) AS days_to_due
            FROM (
              SELECT h.id, h.sales_order_register_code, h.order_num, h.order_date, h.expected_delivery_date AS due_date, h.customer_po_ref, h.customer_po_date,
                     h.location_master_id, lm.location_name, h.customer_master_id, h.customer_name, h.customer_gstin, cm.customer_phone,
                     h.sales_agent_master_id, sa.sales_agent_name, h.taxable_amount, h.total_amount, h.status,
                     h.source_doc_type, h.source_doc_id, sq.quotation_num AS source_quotation_num,
                     h.converted_doc_type, h.converted_doc_id, COALESCE(cb.bill_num, cp.proforma_num, cc.challan_num) AS converted_doc_num,
                     (h.converted_doc_id IS NULL OR h.converted_doc_type = 'sales_register') AS open_for_billing,
                     COALESCE(f.item_count, 0) AS item_count,
                     COALESCE(f.ordered_qty, 0)::numeric(18, 3) AS ordered_qty,
                     COALESCE(f.billed_qty, 0)::numeric(18, 3) AS billed_qty,
                     COALESCE(f.delivered_qty, 0)::numeric(18, 3) AS delivered_qty,
                     (COALESCE(f.ordered_qty, 0) - COALESCE(f.billed_qty, 0))::numeric(18, 3) AS unbilled_qty,
                     (CASE WHEN h.status = 'posted' AND COALESCE(f.line_value, 0) > 0 THEN round(h.total_amount * f.unbilled_line_value / f.line_value, 2) ELSE 0 END)::numeric(18, 2) AS unbilled_value,
                     COALESCE(inv.invoices, '[]'::json) AS invoices, COALESCE(dch.challans, '[]'::json) AS challans,
                     COALESCE(adv.paid, 0)::numeric(18, 2) AS advance_paid, COALESCE(adv.balance, 0)::numeric(18, 2) AS advance_balance
                FROM salesmgmt.sales_order_register h
                LEFT JOIN mastercreations.location_master lm ON lm.business_id = h.business_id AND lm.id = h.location_master_id
                LEFT JOIN customermgmt.customer_master cm ON cm.business_id = h.business_id AND cm.id = h.customer_master_id
                LEFT JOIN salesmgmt.sales_agent_master sa ON sa.business_id = h.business_id AND sa.id = h.sales_agent_master_id
                LEFT JOIN salesmgmt.sales_quotation_register sq ON h.source_doc_type = 'sales_quotation' AND sq.business_id = h.business_id AND sq.id = h.source_doc_id
                LEFT JOIN salesmgmt.sales_register cb ON h.converted_doc_type = 'sales_register' AND cb.business_id = h.business_id AND cb.id = h.converted_doc_id
                LEFT JOIN salesmgmt.sales_proforma_register cp ON h.converted_doc_type = 'sales_proforma' AND cp.business_id = h.business_id AND cp.id = h.converted_doc_id
                LEFT JOIN salesmgmt.sales_delivery_challan_register cc ON h.converted_doc_type = 'sales_delivery_challan' AND cc.business_id = h.business_id AND cc.id = h.converted_doc_id
                LEFT JOIN LATERAL (
                  SELECT count(*)::int AS item_count, sum(fl.item_qty) AS ordered_qty, sum(fl.billed_qty) AS billed_qty, sum(fl.delivered_qty) AS delivered_qty,
                         sum(fl.item_row_total) AS line_value,
                         sum(CASE WHEN fl.item_qty > 0 THEN fl.item_row_total * (fl.item_qty - fl.billed_qty) / fl.item_qty ELSE 0 END) AS unbilled_line_value
                    FROM (${orderLineFulfilmentSql('o.id = h.id')}) fl
                ) f ON true
                LEFT JOIN LATERAL (
                  SELECT json_agg(json_build_object('id', s.id, 'bill_num', s.bill_num, 'business_date', s.business_date, 'total_amount', s.total_amount, 'via', s.source_doc_type) ORDER BY s.created_at) AS invoices
                    FROM salesmgmt.sales_register s
                   WHERE s.business_id = h.business_id AND s.status = 'posted'
                     AND ((s.source_doc_type = 'sales_order' AND s.source_doc_id = h.id)
                       OR (s.source_doc_type = 'sales_proforma' AND s.source_doc_id IN (${fromOrder('sales_proforma_register')}))
                       OR (s.source_doc_type = 'sales_delivery_challan' AND s.source_doc_id IN (${fromOrder('sales_delivery_challan_register')})))
                ) inv ON true
                LEFT JOIN LATERAL (
                  SELECT json_agg(json_build_object('id', c.id, 'challan_num', c.challan_num, 'challan_date', c.challan_date) ORDER BY c.created_at) AS challans
                    FROM salesmgmt.sales_delivery_challan_register c
                   WHERE c.business_id = h.business_id AND c.source_doc_type = 'sales_order' AND c.source_doc_id = h.id AND c.status = 'posted'
                ) dch ON true
                LEFT JOIN LATERAL (
                  SELECT sum(a.amount - a.refunded_amount) AS paid, sum(a.amount - a.adjusted_amount - a.refunded_amount) AS balance
                    FROM salesmgmt.sales_order_advance a
                   WHERE a.business_id = h.business_id AND a.sales_order_register_id = h.id
                ) adv ON true
               WHERE ${w.sql}
            ) x
        ) r${outer.length ? ` WHERE ${outer.join(' AND ')}` : ''}`;

    return { sql, bind: w.bind };
  }

  private allOrderRows(businessId: string, q: OrderRegisterQueryDto, limit: number) {
    const { sql, bind } = this.orderRegisterSql(businessId, q, q.status);

    return this.sequelize.query<Row>(`${sql} ORDER BY r.order_date DESC, r.sales_order_register_code DESC LIMIT ${limit}`, { bind, type: QueryTypes.SELECT });
  }

  private async orderTotals(businessId: string, q: OrderRegisterFilterDto, extra?: string): Promise<Row> {
    const { sql, bind } = this.orderRegisterSql(businessId, q, undefined, undefined, extra);
    const [row] = await this.sequelize.query<Row>(
      `SELECT count(*) FILTER (WHERE x.status = 'posted')::int AS active_count,
              COALESCE(sum(x.total_amount) FILTER (WHERE x.status = 'posted'), 0) AS order_book_value,
              count(*) FILTER (WHERE x.lifecycle_status = 'pending')::int AS pending_count,
              count(*) FILTER (WHERE x.lifecycle_status IN ('partially_dispatched', 'dispatched'))::int AS dispatched_count,
              count(*) FILTER (WHERE x.lifecycle_status = 'partially_invoiced')::int AS partially_invoiced_count,
              count(*) FILTER (WHERE x.lifecycle_status = 'invoiced')::int AS completed_count,
              count(*) FILTER (WHERE x.status = 'posted' AND x.lifecycle_status <> 'invoiced')::int AS open_count,
              count(*) FILTER (WHERE x.overdue)::int AS overdue_count,
              count(*) FILTER (WHERE x.due_today)::int AS due_today_count,
              count(*) FILTER (WHERE x.status = 'draft')::int AS held_count,
              count(*) FILTER (WHERE x.status = 'cancelled')::int AS cancelled_count,
              COALESCE(sum(x.unbilled_value) FILTER (WHERE x.status = 'posted'), 0) AS unbilled_backlog,
              COALESCE(sum(x.advance_paid) FILTER (WHERE x.status = 'posted'), 0) AS advance_received,
              COALESCE(sum(x.advance_balance) FILTER (WHERE x.status = 'posted'), 0) AS advance_balance
         FROM (${sql}) x`,
      { bind, type: QueryTypes.SELECT },
    );

    return row;
  }

  /** Per-line ordered / billed / delivered qty of one order. */
  private orderFulfilment(businessId: string, orderId: string, t?: Transaction) {
    return this.sequelize.query<OrderLineFulfilment>(`${orderLineFulfilmentSql('o.id = $2')} ORDER BY ol.line_no`, {
      bind: [businessId, orderId],
      type: QueryTypes.SELECT,
      transaction: t,
    });
  }

  // ---------------------------------------------------------------- detail / print / invoice

  /** Order with lines (HSN, unit, reserved / available stock, tiers), customer card, quotation, advances, credit and GST by rate. */
  override async getDetail(businessId: string, id: string) {
    const detail = (await super.getDetail(businessId, id)) as Row & { lines: Row[] };
    const reg = this.orderRegisterSql(businessId, {}, undefined, id);
    const [[status], fulfilment, reservations, enriched, advances, links, customer] = await Promise.all([
      this.sequelize.query<Row>(reg.sql, { bind: reg.bind, type: QueryTypes.SELECT }),
      this.orderFulfilment(businessId, id),
      this.sequelize.query<{ source_line_id: string; reserved_qty: string; fulfilled_qty: string; status: string; expires_at: Date | null }>(
        `SELECT source_line_id, reserved_qty, fulfilled_qty, status, expires_at FROM inventorymgmt.stock_reservation
          WHERE business_id = $1 AND source_doc_type = 'sales_order' AND source_doc_id = $2 AND status <> 'released'`,
        { bind: [businessId, id], type: QueryTypes.SELECT },
      ),
      this.enrichLines(businessId, detail.location_master_id as string, detail.lines, id),
      this.listAdvances(businessId, id),
      this.sequelize.query<Row>(
        `SELECT (SELECT quotation_num FROM salesmgmt.sales_quotation_register q WHERE q.business_id = $1 AND q.id = $2) AS source_doc_num,
                COALESCE((SELECT bill_num FROM salesmgmt.sales_register s WHERE s.business_id = $1 AND s.id = $3),
                         (SELECT proforma_num FROM salesmgmt.sales_proforma_register p WHERE p.business_id = $1 AND p.id = $3),
                         (SELECT challan_num FROM salesmgmt.sales_delivery_challan_register c WHERE c.business_id = $1 AND c.id = $3)) AS converted_doc_num`,
        { bind: [businessId, detail.source_doc_id ?? null, detail.converted_doc_id ?? null], type: QueryTypes.SELECT },
      ),
      detail.customer_master_id ? this.customerCard(businessId, detail.customer_master_id as string) : Promise.resolve(null),
    ]);
    const resOf = new Map(reservations.map((r) => [r.source_line_id, r]));
    const fulfilOf = new Map(fulfilment.map((f) => [f.order_line_id, f]));
    const lines = enriched.lines.map((l): Row => {
      const r = resOf.get(l.id as string);

      const f = fulfilOf.get(l.id as string);

      return {
        ...l,
        reserved_qty: r ? qty(r.reserved_qty) : '0.000',
        reserved_open_qty: r && r.status === 'active' ? qty(D(r.reserved_qty).minus(r.fulfilled_qty)) : '0.000',
        reservation_status: r?.status ?? null,
        reservation_expires_at: r?.expires_at ?? null,
        invoiced_qty: qty(f?.billed_qty ?? 0),
        delivered_qty: qty(f?.delivered_qty ?? 0),
        balance_qty: qty(D(f?.item_qty ?? (l.item_qty as string)).minus(f?.billed_qty ?? 0)),
      };
    });
    const total = D(detail.total_amount as string);

    return {
      ...detail,
      ...links[0],
      customer,
      lines,
      fulfilment: status
        ? {
            lifecycle_status: status.lifecycle_status,
            status_label: status.status_label,
            ordered_qty: status.ordered_qty,
            invoiced_qty: status.billed_qty,
            delivered_qty: status.delivered_qty,
            unbilled_qty: status.unbilled_qty,
            unbilled_value: status.unbilled_value,
            overdue: status.overdue,
            due_today: status.due_today,
            can_invoice: status.can_invoice,
            can_dispatch: status.can_dispatch,
            invoices: status.invoices,
            challans: status.challans,
          }
        : null,
      stock: enriched.summary,
      item_count: lines.length,
      total_qty: lines.reduce((acc, l) => acc.plus(l.item_qty as string), D(0)).toFixed(3),
      tax_summary: taxSummary(detail.lines),
      advance: { received: advances.received, adjusted: advances.adjusted, refunded: advances.refunded, balance: advances.balance, receipts: advances.advances },
      balance_after_advance: money(Decimal.max(total.minus(advances.balance), 0)),
      credit: detail.customer_master_id && detail.status !== 'cancelled'
        ? await this.creditPanel(businessId, detail.customer_master_id as string, id, money(total.minus(advances.balance)))
        : null,
    };
  }

  /** Print SO payload: seller, order (with PO ref, delivery date, lines), GST by rate, advances. */
  async print(businessId: string, id: string) {
    const order = await this.getDetail(businessId, id);
    const [seller] = await this.sequelize.query<Row>(
      `SELECT b.business_name, l.location_name, l.address, l.city, l.pin, l.state_code, l.phone, g.gstin
         FROM mastercreations.business_master b
         JOIN mastercreations.location_master l ON l.business_id = b.id AND l.id = $2
         LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
        WHERE b.id = $1`,
      { bind: [businessId, (order as Row).location_master_id], type: QueryTypes.SELECT },
    );

    return { seller, order, tax_summary: order.tax_summary, advance: order.advance };
  }

  /**
   * "Convert to Invoice": the POST /sales-registers body that bills what is still to invoice on this confirmed order,
   * at its order prices (schemes off, order discount kept). An order can be billed in parts: after a bill the draft
   * holds only the balance qty of each line (other charges / discounts go on the first bill only). Advances are
   * adjusted by the bill itself; send payments only for the rest.
   */
  async invoiceDraft(businessId: string, id: string) {
    const h = await this.header(businessId, id);

    assertDocumentStatus(h as { status: string }, [DocumentStatus.Posted], 'invoice');
    if (h.converted_doc_id && h.converted_doc_type !== 'sales_register') {
      const [c] = await this.sequelize.query<{ status: string }>(
        `SELECT status FROM salesmgmt.${h.converted_doc_type === 'sales_proforma' ? 'sales_proforma_register' : 'sales_delivery_challan_register'} WHERE business_id = $1 AND id = $2`,
        { bind: [businessId, h.converted_doc_id], type: QueryTypes.SELECT },
      );

      if (c && c.status !== 'cancelled') {
        throw new ConflictException({ message: 'The order was carried into another document; invoice that one instead', details: { code: 'ALREADY_CONVERTED', converted_doc_type: h.converted_doc_type } });
      }
    }

    const fulfilment = await this.orderFulfilment(businessId, id);
    const open = fulfilment.filter((l) => D(l.item_qty).gt(l.billed_qty));

    if (!open.length) throw new ConflictException({ message: 'The order is fully invoiced', details: { code: 'ORDER_FULLY_INVOICED' } });

    const firstBill = fulfilment.every((l) => D(l.billed_qty).isZero());
    const lineValue = fulfilment.reduce((acc, l) => acc.plus(l.item_row_total), D(0));
    const openValue = fulfilment.reduce((acc, l) => (D(l.item_qty).gt(0) ? acc.plus(D(l.item_row_total).times(D(l.item_qty).minus(l.billed_qty)).div(l.item_qty)) : acc), D(0));
    const total = D(h.total_amount as string);
    const toInvoice = firstBill || lineValue.isZero() ? total : total.times(openValue).div(lineValue);
    const advance = await this.advanceBalance(businessId, id);
    const ref = h.customer_po_ref ? `SO ${h.order_num} / PO ${h.customer_po_ref}` : `SO ${h.order_num}`;

    return {
      bill: {
        location_master_id: h.location_master_id,
        customer_master_id: h.customer_master_id,
        sales_agent_master_id: h.sales_agent_master_id ?? undefined,
        source_doc_type: 'sales_order',
        source_doc_id: id,
        apply_schemes: false,
        other_charges: firstBill && D(h.other_charges as string).gt(0) ? money(h.other_charges as string) : undefined,
        other_discounts: firstBill && D(h.other_discounts as string).gt(0) ? money(h.other_discounts as string) : undefined,
        comments: firstBill ? `Against ${ref}` : `Against ${ref} (balance)`,
        // Rates and line discounts come from the order lines (source_line_id); qty = what is left to invoice.
        lines: open.map((l) => ({ source_line_id: l.order_line_id, item_master_id: l.item_master_id, item_qty: qty(D(l.item_qty).minus(l.billed_qty)) })),
      },
      order_total: money(total),
      partial: !firstBill,
      invoiced_value: money(total.minus(toInvoice)),
      to_invoice: money(toInvoice),
      advance_to_adjust: money(Decimal.min(advance, toInvoice)),
      payable: money(Decimal.max(toInvoice.minus(advance), 0)),
    };
  }

  // ---------------------------------------------------------------- internals

  /** Adds AVAIL. STOCK, shortfall and the item's tiers to priced or saved lines; a summary of what cannot be reserved. */
  private async enrichLines(businessId: string, locationId: string, lines: Row[], orderId: string | null) {
    const ids = [...new Set(lines.map((l) => l.item_master_id as string))];
    const [avail, tiers, tracked] = await Promise.all([
      this.sales.availability(businessId, locationId, ids, orderId),
      loadTiers(this.sequelize, businessId, ids),
      this.sequelize.query<{ id: string; tracked: boolean }>(
        `SELECT im.id, (it.is_stock_tracked AND im.item_structure <> 'bundle') AS tracked FROM inventorymgmt.item_master im
           JOIN inventorymgmt.item_type it ON it.business_id = im.business_id AND it.id = im.item_type_id
          WHERE im.business_id = $1 AND im.id = ANY($2::uuid[])`,
        { bind: [businessId, ids], type: QueryTypes.SELECT },
      ),
    ]);
    const isTracked = new Map(tracked.map((x) => [x.id, x.tracked]));
    const left = new Map(ids.map((i) => [i, Decimal.max(D(avail.get(i)?.available), 0)]));
    let shortLines = 0;

    const out = lines.map((l): Row => {
      const itemId = l.item_master_id as string;
      const a = avail.get(itemId);
      const stockTracked = isTracked.get(itemId) ?? true;
      const wanted = D(l.item_qty as string);
      const free = left.get(itemId) ?? D(0);
      const covered = stockTracked ? Decimal.min(wanted, free) : wanted;

      if (stockTracked) left.set(itemId, free.minus(covered));
      if (covered.lt(wanted)) shortLines++;

      return {
        ...l,
        stock_tracked: stockTracked,
        on_hand: a?.on_hand ?? '0.000',
        available_qty: stockTracked ? (a?.available ?? '0.000') : null,
        short_qty: wanted.minus(covered).toFixed(3),
        price_tiers: (tiers.get(itemId) ?? []).map((t) => priceTier(t, l.item_mrp as string | null)),
        price_tier_no: l.price_tier_no ?? null,
      };
    });

    return { lines: out, summary: { fully_available: shortLines === 0, short_lines: shortLines } };
  }

  private async customerCard(businessId: string, customerId: string): Promise<Row> {
    const [row] = await this.sequelize.query<Row>(
      `SELECT id AS customer_master_id, customer_master_code, customer_name, customer_type, customer_tier, customer_gstin, customer_state_code, customer_phone,
              customer_whatsapp, customer_email, customer_allow_credit, customer_credit_limit, customer_credit_days,
              concat_ws(', ', NULLIF(customer_add1, ''), NULLIF(customer_add2, ''), NULLIF(customer_city, ''), NULLIF(customer_pincode, '')) AS address
         FROM customermgmt.customer_master WHERE business_id = $1 AND id = $2`,
      { bind: [businessId, customerId], type: QueryTypes.SELECT },
    );

    if (!row) throw new NotFoundException({ message: 'Customer not found', details: { code: 'CUSTOMER_NOT_FOUND' } });

    return row;
  }

  /**
   * Credit Avail.: limit − unpaid posted bills − what other confirmed orders still have to invoice (less their advances).
   * thisOrder = what this order will still leave to pay.
   */
  private async creditPanel(businessId: string, customerId: string, excludeOrderId: string | null, thisOrder: string, t?: Transaction): Promise<OrderCreditPanel> {
    const [r] = await this.sequelize.query<{ allow: boolean; credit_limit: string | null; outstanding: string; open_orders: string }>(
      `SELECT c.customer_allow_credit AS allow, c.customer_credit_limit AS credit_limit,
              COALESCE((SELECT sum(s.balance_due) FROM salesmgmt.sales_register s WHERE s.business_id = c.business_id AND s.customer_master_id = c.id AND s.status = 'posted'), 0)::text AS outstanding,
              '0' AS open_orders
         FROM customermgmt.customer_master c WHERE c.business_id = $1 AND c.id = $2`,
      { bind: [businessId, customerId], type: QueryTypes.SELECT, transaction: t },
    );
    // Other confirmed orders: what is still to invoice on them, less their unadjusted advances.
    const reg = this.orderRegisterSql(businessId, { customer_master_id: customerId }, undefined, undefined, `h.status = 'posted'`);
    const n = reg.bind.push(excludeOrderId);
    const [open] = await this.sequelize.query<{ open_orders: string }>(
      `SELECT COALESCE(sum(r.unbilled_value - r.advance_balance) FILTER (WHERE r.unbilled_value > 0 AND ($${n}::uuid IS NULL OR r.id <> $${n})), 0)::text AS open_orders
         FROM (${reg.sql}) r`,
      { bind: reg.bind, type: QueryTypes.SELECT, transaction: t },
    );

    if (r) r.open_orders = open.open_orders;
    const limit = r?.credit_limit && D(r.credit_limit).gt(0) ? D(r.credit_limit) : null;
    const available = limit ? limit.minus(r.outstanding).minus(r.open_orders) : null;
    const after = available ? available.minus(thisOrder) : null;

    return {
      allow_credit: !!r?.allow,
      credit_limit: limit ? money(limit) : null,
      outstanding: money(r?.outstanding),
      open_orders: money(r?.open_orders),
      available: available ? money(available) : null,
      this_order: money(thisOrder),
      available_after_order: after ? money(after) : null,
      exceeds_limit: !!after && after.lt(0),
    };
  }
}
