import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextSeriesNo, peekDocNo, salesDocYear } from '../../../common/utils/doc-number.util';
import { assertDocumentStatus, DocumentStatus, todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, money, qty } from '../../../common/utils/money.util';
import { loadTiers, priceTier } from '../../inventorymgmt/item-price-tier/item-price-tier.util';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { SalesContextService, SalesSettingRow } from '../sales-document/sales-context.service';
import { SalesDocumentInput, SalesDocumentService, SalesDocWarning, taxSummary } from '../sales-document/sales-document.service';
import {
  ImportQuotationQueryDto,
  PreviewSalesOrderRegisterDto,
  RefundSalesOrderAdvanceDto,
  SalesOrderAdvanceDto,
  SalesOrderAvailabilityQueryDto,
  SalesOrderContextQueryDto,
} from './sales-order-register.dto';

type Row = Record<string, unknown>;

/** Payment modes that bring no money in, so cannot be an advance. */
const NON_CASH_MOPS = ['credit', 'credit_note', 'loyalty_points'];
const bad = (message: string, code: string, extra: Row = {}) => new BadRequestException({ message, details: { code, ...extra } });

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

  constructor(sales: SalesContextService, context: PostingContextService, posting: StockPostingService, sequelize: Sequelize) {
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

  /** Header of a new order: number it will get (SO/26-27/00318), date, FY, pricing rules, location GSTIN, customer credit. */
  async entryContext(businessId: string, q: SalesOrderContextQueryDto) {
    const settings = await this.sales.settings(businessId);
    const location = await this.context.location(businessId, q.location_master_id);
    const date = q.order_date ?? todayIst();
    const year = await this.context.yearFor(businessId, location.legal_entity_master_id, date);
    const customer = q.customer_master_id ? await this.customerCard(businessId, q.customer_master_id) : null;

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
      reserves_stock_on: 'confirm',
      customer,
      credit: customer ? await this.creditPanel(businessId, customer.customer_master_id as string, null, '0') : null,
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

  // ---------------------------------------------------------------- advances

  async listAdvances(businessId: string, orderId: string) {
    await this.header(businessId, orderId);

    const rows = await this.sequelize.query<Row>(
      `SELECT a.id, a.receipt_no, a.receipt_date, a.mode_of_payment_id, p.mop_name, p.mop_type, a.amount, a.adjusted_amount, a.refunded_amount,
              (a.amount - a.adjusted_amount - a.refunded_amount) AS balance, a.reference_no, a.counter_master_id, a.cashier_shift_id, a.status,
              a.refunded_at, a.refund_reason, a.comments, a.created_at, a.created_by
         FROM salesmgmt.sales_order_advance a JOIN accounts.mode_of_payment p ON p.business_id = a.business_id AND p.id = a.mode_of_payment_id
        WHERE a.business_id = $1 AND a.sales_order_register_id = $2 ORDER BY a.created_at`,
      { bind: [businessId, orderId], type: QueryTypes.SELECT },
    );
    const sum = (k: string) => money(rows.reduce((acc, r) => acc.plus(r[k] as string), D(0)));

    return { advances: rows, received: sum('amount'), adjusted: sum('adjusted_amount'), refunded: sum('refunded_amount'), balance: sum('balance') };
  }

  async recordAdvance(auth: BusinessAuthUser, orderId: string, dto: SalesOrderAdvanceDto) {
    await this.sequelize.transaction((t) => this.recordAdvanceInTransaction(auth, orderId, dto, t));

    return this.listAdvances(auth.businessId, orderId);
  }

  /**
   * Receipt ADV/<FY>/<n> against a draft or confirmed order (not one already invoiced). The money counts in the open
   * shift of the counter it was taken at; advances together may not exceed the order total.
   */
  private async recordAdvanceInTransaction(auth: BusinessAuthUser, orderId: string, dto: SalesOrderAdvanceDto, t: Transaction) {
    const h = await this.header(auth.businessId, orderId, t);

    assertDocumentStatus(h as { status: string }, [DocumentStatus.Draft, DocumentStatus.Posted], 'take an advance on');
    if (h.converted_doc_type === 'sales_register') throw new ConflictException({ message: 'The order is already invoiced; take the payment on the bill', details: { code: 'ORDER_INVOICED' } });
    if (!h.customer_master_id) throw bad('An advance needs a customer', 'CUSTOMER_REQUIRED');

    const amount = D(dto.amount);

    if (amount.lte(0)) throw bad('Advance must be greater than zero', 'INVALID_AMOUNT', { field: 'advance.amount' });

    const mop = await this.sales.modeOfPayment(auth.businessId, dto.mode_of_payment_id, t);

    if (NON_CASH_MOPS.includes(mop.mop_type)) throw bad(`${mop.mop_name} cannot be used for an advance`, 'MOP_NOT_ALLOWED', { field: 'advance.mode_of_payment_id' });

    const balance = await this.advanceBalance(auth.businessId, orderId, t);

    if (balance.plus(amount).gt(h.total_amount as string)) {
      throw bad(`Advances (${money(balance.plus(amount))}) would exceed the order total (${money(h.total_amount as string)})`, 'ADVANCE_EXCEEDS_TOTAL', { field: 'advance.amount' });
    }

    const location = await this.context.location(auth.businessId, h.location_master_id as string, t);
    const date = todayIst();
    const shiftId = await this.shiftFor(auth.businessId, dto.counter_master_id, location.id, t);

    await this.sales.assertDayOpen(auth.businessId, location.id, date, t);

    const year = await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date, t);
    const receiptNo = await nextSeriesNo(this.sequelize, t, { table: 'salesmgmt.sales_order_advance', column: 'receipt_no', businessId: auth.businessId, prefix: 'ADV', fyLabel: salesDocYear(year.fy_label) });

    await this.sequelize.query(
      `INSERT INTO salesmgmt.sales_order_advance (business_id, sales_order_register_id, customer_master_id, location_master_id, financial_year_id, receipt_no, receipt_date,
              mode_of_payment_id, mop_account_id, amount, reference_no, counter_master_id, cashier_shift_id, comments, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8, $9, $10, $11, $12, $13, $14, $15, $15)`,
      {
        bind: [auth.businessId, orderId, h.customer_master_id, location.id, year.id, receiptNo, date, mop.id, mop.mop_account_id, money(amount), dto.reference_no ?? null,
          dto.counter_master_id ?? null, shiftId, dto.comments ?? null, auth.actorId],
        transaction: t,
      },
    );
  }

  /** Pays back the unadjusted balance of an advance (out of the counter's open shift). */
  async refundAdvance(auth: BusinessAuthUser, orderId: string, advanceId: string, dto: RefundSalesOrderAdvanceDto) {
    await this.sequelize.transaction(async (t) => {
      const h = await this.header(auth.businessId, orderId, t);
      const [a] = await this.sequelize.query<Row>(
        'SELECT * FROM salesmgmt.sales_order_advance WHERE business_id = $1 AND id = $2 AND sales_order_register_id = $3 FOR UPDATE',
        { bind: [auth.businessId, advanceId, orderId], type: QueryTypes.SELECT, transaction: t },
      );

      if (!a) throw new NotFoundException({ message: 'Advance not found', details: { code: 'ADVANCE_NOT_FOUND' } });

      const balance = D(a.amount as string).minus(a.adjusted_amount as string).minus(a.refunded_amount as string);

      if (a.status !== 'received' || balance.lte(0)) throw new ConflictException({ message: `Advance ${a.receipt_no} has nothing left to refund`, details: { code: 'ADVANCE_CLOSED' } });

      const shiftId = await this.shiftFor(auth.businessId, dto.counter_master_id, h.location_master_id as string, t);

      await this.sales.assertDayOpen(auth.businessId, h.location_master_id as string, todayIst(), t);
      await this.sequelize.query(
        `UPDATE salesmgmt.sales_order_advance SET refunded_amount = refunded_amount + $3, refund_shift_id = $4, refunded_at = now(), refunded_by = $5, refund_reason = $6,
                status = CASE WHEN adjusted_amount > 0 THEN 'adjusted' ELSE 'refunded' END, updated_at = now(), updated_by = $5
          WHERE business_id = $1 AND id = $2`,
        { bind: [auth.businessId, advanceId, money(balance), shiftId, auth.actorId, dto.reason], transaction: t },
      );
    });

    return this.listAdvances(auth.businessId, orderId);
  }

  private async shiftFor(businessId: string, counterId: string | undefined, locationId: string, t: Transaction): Promise<string | null> {
    if (counterId) return (await this.sales.openShift(businessId, counterId, locationId, t)).id;

    const settings = await this.sales.settings(businessId, t);

    if (settings.require_open_shift) throw bad('counter_master_id is required (money is taken in an open shift)', 'COUNTER_REQUIRED', { field: 'counter_master_id' });

    return null;
  }

  private async advanceBalance(businessId: string, orderId: string, t?: Transaction): Promise<Decimal> {
    const [row] = await this.sequelize.query<{ balance: string }>(
      `SELECT COALESCE(sum(amount - adjusted_amount - refunded_amount), 0)::text AS balance FROM salesmgmt.sales_order_advance
        WHERE business_id = $1 AND sales_order_register_id = $2`,
      { bind: [businessId, orderId], type: QueryTypes.SELECT, transaction: t },
    );

    return D(row.balance);
  }

  // ---------------------------------------------------------------- detail / print / invoice

  /** Order with lines (HSN, unit, reserved / available stock, tiers), customer card, quotation, advances, credit and GST by rate. */
  override async getDetail(businessId: string, id: string) {
    const detail = (await super.getDetail(businessId, id)) as Row & { lines: Row[] };
    const [reservations, enriched, advances, links, customer] = await Promise.all([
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
    const lines = enriched.lines.map((l): Row => {
      const r = resOf.get(l.id as string);

      return { ...l, reserved_qty: r ? qty(r.reserved_qty) : '0.000', reservation_status: r?.status ?? null, reservation_expires_at: r?.expires_at ?? null };
    });
    const total = D(detail.total_amount as string);

    return {
      ...detail,
      ...links[0],
      customer,
      lines,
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
   * "Convert Invoice": the POST /sales-registers body that bills this confirmed order at its order prices
   * (schemes off, order discount kept). Advances are adjusted by the bill itself; send payments only for the rest.
   */
  async invoiceDraft(businessId: string, id: string) {
    const h = await this.header(businessId, id);

    assertDocumentStatus(h as { status: string }, [DocumentStatus.Posted], 'invoice');
    if (h.converted_doc_id) {
      const [c] = await this.sequelize.query<{ status: string }>(
        `SELECT status FROM salesmgmt.${h.converted_doc_type === 'sales_register' ? 'sales_register' : h.converted_doc_type === 'sales_proforma' ? 'sales_proforma_register' : 'sales_delivery_challan_register'}
          WHERE business_id = $1 AND id = $2`,
        { bind: [businessId, h.converted_doc_id], type: QueryTypes.SELECT },
      );

      if (c && c.status !== 'cancelled') throw new ConflictException({ message: 'The order is already converted', details: { code: 'ALREADY_CONVERTED', converted_doc_type: h.converted_doc_type } });
    }

    const lines = await this.sequelize.query<{ id: string; item_master_id: string; item_qty: string }>(
      `SELECT id, item_master_id, item_qty FROM salesmgmt.sales_order_register_details WHERE business_id = $1 AND sales_order_register_id = $2 ORDER BY line_no`,
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );
    const advance = await this.advanceBalance(businessId, id);
    const total = D(h.total_amount as string);

    return {
      bill: {
        location_master_id: h.location_master_id,
        customer_master_id: h.customer_master_id,
        sales_agent_master_id: h.sales_agent_master_id ?? undefined,
        source_doc_type: 'sales_order',
        source_doc_id: id,
        apply_schemes: false,
        other_charges: D(h.other_charges as string).gt(0) ? money(h.other_charges as string) : undefined,
        other_discounts: D(h.other_discounts as string).gt(0) ? money(h.other_discounts as string) : undefined,
        comments: h.customer_po_ref ? `Against SO ${h.order_num} / PO ${h.customer_po_ref}` : `Against SO ${h.order_num}`,
        // Rates and line discounts come from the order lines (source_line_id).
        lines: lines.map((l) => ({ source_line_id: l.id, item_master_id: l.item_master_id, item_qty: qty(l.item_qty) })),
      },
      order_total: money(total),
      advance_to_adjust: money(Decimal.min(advance, total)),
      payable: money(Decimal.max(total.minus(advance), 0)),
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
   * Credit Avail.: limit − unpaid posted bills − other confirmed orders not yet invoiced (less their advances).
   * thisOrder = what this order will still leave to pay.
   */
  private async creditPanel(businessId: string, customerId: string, excludeOrderId: string | null, thisOrder: string, t?: Transaction): Promise<OrderCreditPanel> {
    const [r] = await this.sequelize.query<{ allow: boolean; credit_limit: string | null; outstanding: string; open_orders: string }>(
      `SELECT c.customer_allow_credit AS allow, c.customer_credit_limit AS credit_limit,
              COALESCE((SELECT sum(s.balance_due) FROM salesmgmt.sales_register s WHERE s.business_id = c.business_id AND s.customer_master_id = c.id AND s.status = 'posted'), 0)::text AS outstanding,
              COALESCE((SELECT sum(o.total_amount - COALESCE((SELECT sum(a.amount - a.adjusted_amount - a.refunded_amount) FROM salesmgmt.sales_order_advance a
                                                              WHERE a.business_id = o.business_id AND a.sales_order_register_id = o.id), 0))
                          FROM salesmgmt.sales_order_register o
                         WHERE o.business_id = c.business_id AND o.customer_master_id = c.id AND o.status = 'posted' AND ($3::uuid IS NULL OR o.id <> $3)
                           AND NOT EXISTS (SELECT 1 FROM salesmgmt.sales_register s WHERE s.business_id = o.business_id AND s.id = o.converted_doc_id AND s.status = 'posted')), 0)::text AS open_orders
         FROM customermgmt.customer_master c WHERE c.business_id = $1 AND c.id = $2`,
      { bind: [businessId, customerId, excludeOrderId], type: QueryTypes.SELECT, transaction: t },
    );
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
