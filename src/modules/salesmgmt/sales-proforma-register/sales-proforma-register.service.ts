import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException, StreamableFile } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { peekDocNo, salesDocYear } from '../../../common/utils/doc-number.util';
import { assertDocumentStatus, DocumentStatus, todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, money, qty } from '../../../common/utils/money.util';
import { toE164 } from '../../../common/utils/phone.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { CustomerNotificationService } from '../../customermgmt/customer-notification/customer-notification.service';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { addDays, csvFile, pctChange, previousPeriod } from '../../../common/utils/register.util';
import { AdvanceHolder, AdvanceInput, SalesAdvanceService } from '../sales-document/sales-advance.service';
import { SalesContextService, SalesSettingRow } from '../sales-document/sales-context.service';
import { SalesDocumentInput, SalesDocumentService, taxSummary } from '../sales-document/sales-document.service';
import { SalesOrderRegisterService } from '../sales-order-register/sales-order-register.service';
import { PosService } from '../sales-register/pos.service';
import { ImportableOrdersQueryDto, ProformaContextQueryDto, ProformaRegisterFilterDto, ProformaRegisterQueryDto, SendSalesProformaWhatsAppDto } from './sales-proforma-register.dto';

type Row = Record<string, unknown>;

/** DUE DATE when none is given: the proforma date plus this many days. */
export const PROFORMA_DUE_DAYS = 7;
const EXPORT_LIMIT = 10_000;
const PRINT_LIMIT = 2_000;

const inr = (v: unknown) => `₹${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v))}`;

/** "Advance 50%": the advance asked on a total (the full total when no % is set), 2 dp. */
export const requestedAdvance = (total: string | number, pct: string | null | undefined) =>
  money(pct ? D(total).times(pct).div(100) : D(total));

const LIFECYCLE_LABEL: Record<string, string> = {
  draft: 'Draft',
  awaiting_advance: 'Awaiting Advance',
  partially_paid: 'Partially Paid',
  advance_paid: 'Advance Paid',
  converted_to_challan: 'Converted to Challan',
  converted_to_invoice: 'Converted to Invoice',
  cancelled: 'Cancelled',
};

/**
 * Proforma invoices (SRD 3.11-3.12) on the shared sales document engine, plus the Proforma Invoice Register:
 * register with linked SO, advance and conversion status, summary tiles, Excel export, register print, advances
 * ("Advance Paid / Awaiting Advance") and the "Convert to Invoice" hand-off to the POS bill.
 *
 * Advances: a proforma made from a sales order shares the order's advances (the order holds them); a standalone
 * proforma (blank, or from a quotation) holds its own. A bill made from the proforma adjusts them automatically.
 */
@Injectable()
export class SalesProformaRegisterService extends SalesDocumentService {
  protected readonly type = 'sales_proforma' as const;

  constructor(
    sales: SalesContextService,
    context: PostingContextService,
    posting: StockPostingService,
    sequelize: Sequelize,
    private readonly advances: SalesAdvanceService,
    private readonly pos: PosService,
    private readonly orders: SalesOrderRegisterService,
    private readonly customerNotifications: CustomerNotificationService,
  ) {
    super(sales, context, posting, sequelize);
  }

  // ---------------------------------------------------------------- engine hooks

  /** DUE DATE defaults to the proforma date + PROFORMA_DUE_DAYS and may not be before it. */
  protected override applyDefaults(dto: SalesDocumentInput & Row, _settings: SalesSettingRow, date: string): void {
    if (dto.advance_request_pct !== undefined && dto.advance_request_pct !== null && D(dto.advance_request_pct as string).lte(0)) {
      throw new BadRequestException({ message: 'Advance % must be above 0 (omit it to ask for the full amount)', details: { code: 'INVALID_ADVANCE_PCT', field: 'advance_request_pct' } });
    }
    if (!dto.valid_until) dto.valid_until = addDays(date, PROFORMA_DUE_DAYS);
    if ((dto.valid_until as string) < date) {
      throw new BadRequestException({ message: 'Due date cannot be before the proforma date', details: { code: 'INVALID_DATE', field: 'valid_until' } });
    }
  }

  /** A standalone proforma holding advance money cannot be cancelled until it is refunded (an order's advances stay with the order). */
  protected override async beforeCancel(auth: BusinessAuthUser, h: Row, t: Transaction): Promise<void> {
    const holder = await this.holder(auth.businessId, h.id as string, t);

    if (holder.orderId) return;

    const balance = await this.advances.balance(auth.businessId, holder, t);

    if (balance.gt(0)) {
      throw new ConflictException({ message: `Refund the advance of ${money(balance)} before cancelling the proforma`, details: { code: 'ADVANCE_OUTSTANDING', advance_balance: money(balance) } });
    }
  }

  // ---------------------------------------------------------------- entry screen

  /** "New Proforma Invoice (F2)": number it will get, date, default due date, pricing rules and the app-shell header. */
  async entryContext(auth: BusinessAuthUser, q: ProformaContextQueryDto) {
    const settings = await this.sales.settings(auth.businessId);
    const location = await this.context.location(auth.businessId, q.location_master_id);
    const date = q.proforma_date ?? todayIst();
    const year = await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date);

    return {
      location: { id: location.id, location_name: location.location_name, state_code: location.state_code, gstin: location.gstin },
      financial_year: year.fy_label,
      proforma_num_preview: await peekDocNo(this.sequelize, 'salesmgmt.sales_proforma_register', auth.businessId, year.id, this.cfg.prefix, salesDocYear(year.fy_label)),
      proforma_date: date,
      due_days: PROFORMA_DUE_DAYS,
      due_date: addDays(date, PROFORMA_DUE_DAYS),
      price_includes_tax: settings.price_includes_tax,
      max_line_discount_pct: settings.max_line_discount_pct,
      max_bill_discount_pct: settings.max_bill_discount_pct,
      round_off_to: settings.round_off_to,
      header: await this.pos.screenHeader(auth, location, date),
    };
  }

  /** "Proforma Summary" plus the advance asked ("Advance 50%" of the total). */
  override async preview(auth: BusinessAuthUser, input: SalesDocumentInput) {
    const out = await super.preview(auth, input);
    const total = out.totals.total_amount ?? '0';
    const pct = ((out as Row).advance_request_pct as string | null) ?? null;

    return { ...out, advance_request: { pct, amount: requestedAdvance(total, pct), balance_on_delivery: money(D(total).minus(requestedAdvance(total, pct))) } };
  }

  // ---------------------------------------------------------------- linked SO ("LINKED SO REF")

  /** Sales orders a proforma can be raised from: posted, not yet converted or invoiced; newest first. */
  importableOrders(businessId: string, q: ImportableOrdersQueryDto) {
    return this.sequelize.query<Row>(
      `SELECT h.id, h.order_num, h.order_date, h.expected_delivery_date, h.customer_po_ref, h.customer_master_id, h.customer_name, h.customer_gstin,
              h.location_master_id, h.total_amount,
              (SELECT count(*)::int FROM salesmgmt.sales_order_register_details d WHERE d.business_id = h.business_id AND d.sales_order_register_id = h.id) AS item_count,
              COALESCE((SELECT sum(a.amount - a.refunded_amount) FROM salesmgmt.sales_order_advance a
                         WHERE a.business_id = h.business_id AND a.sales_order_register_id = h.id AND a.status <> 'cancelled'), 0)::numeric(18, 2) AS advance_paid
         FROM salesmgmt.sales_order_register h
        WHERE h.business_id = $1 AND h.status = 'posted' AND h.converted_doc_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM salesmgmt.sales_register b WHERE b.business_id = h.business_id AND b.source_doc_type = 'sales_order' AND b.source_doc_id = h.id AND b.status <> 'cancelled')
          AND ($2::uuid IS NULL OR h.customer_master_id = $2) AND ($3::uuid IS NULL OR h.location_master_id = $3)
          AND ($4::text IS NULL OR h.order_num ILIKE $4 OR h.customer_name ILIKE $4 OR h.customer_po_ref ILIKE $4 OR h.customer_gstin ILIKE $4)
        ORDER BY h.order_date DESC, h.sales_order_register_code DESC LIMIT 50`,
      { bind: [businessId, q.customer_master_id ?? null, q.location_master_id ?? null, q.search ? `%${q.search.trim()}%` : null], type: QueryTypes.SELECT },
    );
  }

  /**
   * New PI from a sales order: a draft proforma with the order's customer, lines and prices, linked to it (advances are
   * then shared with the order). Due date and advance % get their defaults; edit with PUT and post as usual.
   */
  async createFromOrder(auth: BusinessAuthUser, orderId: string, advanceRequestPct?: string) {
    const { converted_doc_id: id } = await this.orders.convert(auth, orderId, 'sales_proforma');
    const [h] = await this.sequelize.query<{ proforma_date: string }>('SELECT proforma_date FROM salesmgmt.sales_proforma_register WHERE business_id = $1 AND id = $2', {
      bind: [auth.businessId, id],
      type: QueryTypes.SELECT,
    });

    if (advanceRequestPct !== undefined && D(advanceRequestPct).lte(0)) {
      throw new BadRequestException({ message: 'Advance % must be above 0', details: { code: 'INVALID_ADVANCE_PCT', field: 'advance_request_pct' } });
    }

    await this.sequelize.query(
      `UPDATE salesmgmt.sales_proforma_register SET valid_until = COALESCE(valid_until, $3::date), advance_request_pct = COALESCE($4::numeric, advance_request_pct), updated_at = now()
        WHERE business_id = $1 AND id = $2`,
      { bind: [auth.businessId, id, addDays(h.proforma_date, PROFORMA_DUE_DAYS), advanceRequestPct ?? null] },
    );

    return this.getDetail(auth.businessId, id);
  }

  // ---------------------------------------------------------------- Save & Send PI

  /**
   * "Save & Send PI": posted proforma summary to the customer on WhatsApp (their WhatsApp number, then phone, or `to`)
   * with the advance asked, due date, bank details and the UPI pay link for the advance; logged in the customer message log.
   */
  async sendWhatsApp(auth: BusinessAuthUser, id: string, dto: SendSalesProformaWhatsAppDto) {
    const pi = (await this.getDetail(auth.businessId, id)) as Row & { lines: Row[]; advance_request: Row };

    assertDocumentStatus(pi as unknown as { status: string }, [DocumentStatus.Posted], 'send');
    if (!pi.customer_master_id) {
      throw new BadRequestException({ message: 'Pick a customer to send the proforma to', details: { code: 'CUSTOMER_REQUIRED', field: 'customer_master_id' } });
    }

    const [contact] = await this.sequelize.query<{ customer_phone: string | null; customer_whatsapp: string | null }>(
      'SELECT customer_phone, customer_whatsapp FROM customermgmt.customer_master WHERE business_id = $1 AND id = $2',
      { bind: [auth.businessId, pi.customer_master_id], type: QueryTypes.SELECT },
    );
    const own = contact?.customer_whatsapp ?? (contact?.customer_phone ? toE164(contact.customer_phone) : null);
    const to = dto.to ? toE164(dto.to) : own;

    if (!to) {
      throw new BadRequestException({
        message: dto.to ? 'Invalid WhatsApp number' : 'The customer has no WhatsApp number',
        details: { code: dto.to ? 'PHONE_INVALID' : 'WHATSAPP_MISSING', field: 'to' },
      });
    }

    const payment = await this.paymentDetails(auth.businessId, pi.advance_request.outstanding as string, pi.proforma_num as string);
    const [{ business_name }] = await this.sequelize.query<{ business_name: string }>('SELECT business_name FROM mastercreations.business_master WHERE id = $1', {
      bind: [auth.businessId],
      type: QueryTypes.SELECT,
    });
    const shown = pi.lines.slice(0, 20).map((l) => `${l.line_no}. ${l.item_name} x ${D(l.item_qty as string).toString()} ${l.item_unit_name ?? ''} @ ${inr(l.item_sale_rate)} = ${inr(l.item_row_total)}`);
    const gst = D(pi.cgst_amount as string).plus(pi.sgst_amount as string).plus(pi.igst_amount as string).plus(pi.cess_amount as string);
    const ask = pi.advance_request;
    const text = [
      `${business_name}: Proforma Invoice ${pi.proforma_num}`,
      `Dear ${pi.customer_name}, please find our proforma invoice${pi.linked_order_num ? ` against order ${pi.linked_order_num}` : ''}.`,
      `Date: ${pi.proforma_date}${pi.due_date ? ` | Due: ${pi.due_date}` : ''}`,
      '',
      ...shown,
      ...(pi.lines.length > shown.length ? [`... and ${pi.lines.length - shown.length} more items`] : []),
      '',
      `Taxable value: ${inr(pi.taxable_amount)}`,
      `GST: ${inr(gst)}`,
      ...(D(pi.other_charges as string).gt(0) ? [`Freight & packing: ${inr(pi.other_charges)}`] : []),
      `Proforma total: ${inr(pi.total_amount)}`,
      `Advance${ask.pct ? ` (${D(ask.pct as string).toString()}%)` : ''} payable: ${inr(ask.amount)}${D(ask.received as string).gt(0) ? ` | received: ${inr(ask.received)} | due now: ${inr(ask.outstanding)}` : ''}`,
      ...(payment.bank ? ['', `Bank: ${payment.bank.bank_name ?? ''} | A/c ${payment.bank.account_no} | IFSC ${payment.bank.ifsc ?? '-'} | ${payment.bank.account_name ?? business_name}`] : []),
      ...(payment.upi?.upi_uri ? [`UPI: ${payment.upi.vpa}`] : []),
      '',
      'This is a proforma invoice, not a tax invoice.',
    ].join('\n');
    const outcome = await this.customerNotifications.send({
      businessId: auth.businessId,
      customerId: pi.customer_master_id as string,
      type: 'proforma',
      periodKey: `manual:${id}:${new Date().toISOString()}`,
      to,
      text,
      template: { key: 'proforma', params: [String(pi.customer_name), business_name, String(pi.proforma_num), inr(pi.total_amount), inr(ask.outstanding), String(pi.due_date ?? '-')] },
      actorId: auth.actorId,
    });

    if (outcome.status === 'failed') {
      throw new ServiceUnavailableException({ message: 'WhatsApp message could not be sent; try again', details: { code: 'NOTIFICATION_FAILED' } });
    }

    return { sales_proforma_register_id: id, proforma_num: pi.proforma_num, sent_to: to, ...outcome };
  }

  /**
   * "Bank Details & UPI QR printed on Proforma PDF": the bank account (bank-type payment mode with an account number)
   * and UPI ID chosen for documents (mop_print_on_documents, else the first with details), and a upi://pay link for
   * `amount` (the QR). Either part is null when not set up.
   */
  async paymentDetails(businessId: string, amount: string, note?: string) {
    const [bank] = await this.sequelize.query<Row>(
      `SELECT id AS mode_of_payment_id, mop_name, mop_bank_name AS bank_name, mop_bank_account_name AS account_name, mop_bank_account_no AS account_no,
              mop_bank_ifsc AS ifsc, mop_bank_branch AS branch
         FROM accounts.mode_of_payment WHERE business_id = $1 AND is_active AND mop_type = 'bank' AND mop_bank_account_no IS NOT NULL
        ORDER BY mop_print_on_documents DESC, mop_code LIMIT 1`,
      { bind: [businessId], type: QueryTypes.SELECT },
    );
    const [upiMode] = await this.sequelize.query<{ id: string }>(
      `SELECT id FROM accounts.mode_of_payment WHERE business_id = $1 AND is_active AND mop_type = 'upi' AND mop_upi_vpa IS NOT NULL
        ORDER BY mop_print_on_documents DESC, mop_code LIMIT 1`,
      { bind: [businessId], type: QueryTypes.SELECT },
    );
    const upi = upiMode && D(amount).gt(0) ? await this.pos.upiQr(businessId, { mode_of_payment_id: upiMode.id, amount: money(amount), note: note?.slice(0, 35) }) : null;

    return { bank: (bank as { account_no: string; bank_name: string | null; ifsc: string | null; account_name: string | null } & Row) ?? null, upi };
  }

  // ---------------------------------------------------------------- register screen

  register(businessId: string, q: ProformaRegisterQueryDto) {
    const { sql, bind } = this.registerSql(businessId, q, q.status);

    return sqlPage(this.sequelize, sql, bind, 'r.proforma_date DESC, r.sales_proforma_register_code DESC', q.page, q.pageSize);
  }

  /**
   * Tiles: TOTAL PROFORMA INVOICES (posted + cancelled) and TOTAL PROFORMA VALUE (posted) with change vs the previous
   * period; Advance Paid (any advance kept) / Awaiting Payment (posted, not invoiced, nothing paid) / Cancelled;
   * Converted to Tax Invoice vs Pending Conversion value. Drafts are counted apart.
   */
  async summary(businessId: string, q: ProformaRegisterFilterDto) {
    const current = await this.totals(businessId, q);
    const prevPeriod = q.from && q.to ? previousPeriod(q.from, q.to) : null;
    const previous = prevPeriod ? await this.totals(businessId, { ...q, ...prevPeriod }) : null;

    return {
      period: { from: q.from ?? null, to: q.to ?? null },
      total_proforma_invoices: Number(current.issued_count),
      total_proforma_invoices_change_pct: previous ? pctChange(current.issued_count as number, previous.issued_count as number) : null,
      total_proforma_value: money(current.issued_value as string),
      total_proforma_value_change_pct: previous ? pctChange(current.issued_value as string, previous.issued_value as string) : null,
      advance_paid_count: Number(current.advance_paid_count),
      partially_paid_count: Number(current.partially_paid_count),
      awaiting_payment_count: Number(current.awaiting_count),
      overdue_count: Number(current.overdue_count),
      cancelled_count: Number(current.cancelled_count),
      draft_count: Number(current.draft_count),
      advance_collected: money(current.advance_collected as string),
      converted_to_invoice_count: Number(current.invoiced_count),
      converted_to_invoice_value: money(current.invoiced_value as string),
      pending_conversion_count: Number(current.pending_count),
      pending_conversion_value: money(current.pending_value as string),
      previous_period: prevPeriod,
    };
  }

  /** "Export Excel": the filtered register as CSV (opens in Excel). */
  async exportCsv(businessId: string, q: ProformaRegisterQueryDto): Promise<StreamableFile> {
    const rows = await this.allRows(businessId, q, EXPORT_LIMIT);

    return csvFile(
      ['PI No', 'PI Date', 'Customer', 'GSTIN', 'Due Date', 'Linked SO', 'Proforma Total', 'Advance Paid', 'Advance Balance', 'Status', 'Converted To', 'Overdue'],
      rows.map((r) => [
        r.proforma_num, r.proforma_date, r.customer_name, r.customer_gstin, r.due_date, r.linked_order_num, r.total_amount, r.advance_paid, r.advance_balance,
        r.status_label, r.converted_doc_num, r.overdue ? 'Yes' : '',
      ]),
      `proforma-register-${q.from ?? 'all'}-${q.to ?? todayIst()}.csv`,
    );
  }

  /** "Print Register": business header, the filtered rows and their totals. */
  async registerPrint(businessId: string, q: ProformaRegisterQueryDto) {
    const rows = await this.allRows(businessId, q, PRINT_LIMIT);
    const sum = (k: string) => money(rows.reduce((s, r) => s.plus(r[k] as string), D(0)));

    return {
      seller: await this.seller(businessId, q.location_master_id ?? null),
      filters: { from: q.from ?? null, to: q.to ?? null, status: q.status ?? null, customer_master_id: q.customer_master_id ?? null, search: q.search ?? null },
      rows,
      totals: { count: rows.length, total_amount: sum('total_amount'), advance_paid: sum('advance_paid'), advance_balance: sum('advance_balance') },
      truncated: rows.length === PRINT_LIMIT,
      generated_at: new Date().toISOString(),
    };
  }

  // ---------------------------------------------------------------- detail / print / invoice

  /** Proforma with lines, register status, linked SO / quotation, conversion, advances and GST by rate. */
  override async getDetail(businessId: string, id: string) {
    const detail = (await super.getDetail(businessId, id)) as Row & { lines: Row[] };
    const { sql, bind } = this.registerSql(businessId, {}, undefined, id);
    const [[status], holder] = await Promise.all([this.sequelize.query<Row>(sql, { bind, type: QueryTypes.SELECT }), this.holder(businessId, id)]);
    const advances = await this.advances.list(businessId, holder);
    const total = D(detail.total_amount as string);

    return {
      ...detail,
      due_date: detail.valid_until ?? null,
      lifecycle_status: status?.lifecycle_status ?? detail.status,
      status_label: status?.status_label ?? null,
      overdue: status?.overdue ?? false,
      linked_order_id: status?.linked_order_id ?? null,
      linked_order_num: status?.linked_order_num ?? null,
      linked_quotation_num: status?.linked_quotation_num ?? null,
      converted_doc_num: status?.converted_doc_num ?? null,
      invoice_id: status?.invoice_id ?? null,
      invoice_num: status?.invoice_num ?? null,
      item_count: detail.lines.length,
      total_qty: detail.lines.reduce((acc, l) => acc.plus(l.item_qty as string), D(0)).toFixed(3),
      tax_summary: taxSummary(detail.lines),
      /** held_by: 'order' = shared with the linked sales order; 'proforma' = this proforma's own. */
      advance: { held_by: holder.orderId ? 'order' : 'proforma', ...advances, receipts: advances.advances, advances: undefined },
      balance_after_advance: money(Decimal.max(total.minus(advances.balance), 0)),
      /** "Advance 50%": asked, received (paid less refunds) and still to collect. */
      advance_request: {
        pct: detail.advance_request_pct ?? null,
        amount: requestedAdvance(total.toString(), detail.advance_request_pct as string | null),
        received: money(advances.paid),
        outstanding: money(Decimal.max(D(requestedAdvance(total.toString(), detail.advance_request_pct as string | null)).minus(advances.paid), 0)),
        met: D(advances.paid).gte(requestedAdvance(total.toString(), detail.advance_request_pct as string | null)),
      },
    };
  }

  /** Print / PDF payload: seller, proforma with lines, GST by rate, advances. */
  async print(businessId: string, id: string) {
    const proforma = await this.getDetail(businessId, id);
    const ask = proforma.advance_request;
    // QR for what is still to collect: the advance outstanding, else the balance after advances.
    const due = D(ask.outstanding).gt(0) ? ask.outstanding : proforma.balance_after_advance;

    return {
      seller: await this.seller(businessId, (proforma as Row).location_master_id as string),
      proforma,
      tax_summary: proforma.tax_summary,
      advance: proforma.advance,
      advance_request: ask,
      payment: { ...(await this.paymentDetails(businessId, due, (proforma as Row).proforma_num as string)), amount_due: due },
      /** "No Stock / Ledger Impact". */
      notice: 'This is a proforma invoice and not a tax invoice. No stock or ledger effect.',
    };
  }

  /**
   * "Convert to Invoice": the POST /sales-registers body that bills this posted proforma at its prices (schemes off,
   * additional discount kept). Advances (the proforma's, or its order's) are adjusted by the bill itself.
   */
  async invoiceDraft(businessId: string, id: string) {
    const h = await this.header(businessId, id);

    assertDocumentStatus(h as { status: string }, [DocumentStatus.Posted], 'invoice');
    if (h.converted_doc_id) {
      throw new ConflictException({ message: 'The proforma is already converted; cancel the converted document first', details: { code: 'ALREADY_CONVERTED', converted_doc_type: h.converted_doc_type } });
    }

    const lines = await this.sequelize.query<{ id: string; item_master_id: string; item_qty: string }>(
      'SELECT id, item_master_id, item_qty FROM salesmgmt.sales_proforma_register_details WHERE business_id = $1 AND sales_proforma_register_id = $2 ORDER BY line_no',
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );
    const advance = await this.advances.balance(businessId, await this.holder(businessId, id));
    const total = D(h.total_amount as string);

    return {
      bill: {
        location_master_id: h.location_master_id,
        customer_master_id: h.customer_master_id,
        sales_agent_master_id: h.sales_agent_master_id ?? undefined,
        source_doc_type: 'sales_proforma',
        source_doc_id: id,
        apply_schemes: false,
        other_charges: D(h.other_charges as string).gt(0) ? money(h.other_charges as string) : undefined,
        other_discounts: D(h.other_discounts as string).gt(0) ? money(h.other_discounts as string) : undefined,
        comments: `Against PI ${h.proforma_num}`,
        // Rates and line discounts come from the proforma lines (source_line_id).
        lines: lines.map((l) => ({ source_line_id: l.id, item_master_id: l.item_master_id, item_qty: qty(l.item_qty) })),
      },
      proforma_total: money(total),
      advance_to_adjust: money(Decimal.min(advance, total)),
      payable: money(Decimal.max(total.minus(advance), 0)),
    };
  }

  // ---------------------------------------------------------------- advances

  async listAdvances(businessId: string, id: string) {
    await this.header(businessId, id);

    const holder = await this.holder(businessId, id);

    return { held_by: holder.orderId ? 'order' : 'proforma', ...(await this.advances.list(businessId, holder)) };
  }

  /** "Advance Recd" against a draft or posted proforma not yet invoiced; capped at the holder's total (the order's, when it holds them). */
  async recordAdvance(auth: BusinessAuthUser, id: string, dto: AdvanceInput) {
    await this.sequelize.transaction(async (t) => {
      const h = await this.header(auth.businessId, id, t);
      const holder = await this.holder(auth.businessId, id, t);
      let limit = h.total_amount as string;

      if (holder.orderId) {
        const [o] = await this.sequelize.query<{ total_amount: string; status: string }>(
          'SELECT total_amount, status FROM salesmgmt.sales_order_register WHERE business_id = $1 AND id = $2',
          { bind: [auth.businessId, holder.orderId], type: QueryTypes.SELECT, transaction: t },
        );

        if (o?.status === 'cancelled') throw new ConflictException({ message: 'The linked sales order is cancelled', details: { code: 'ORDER_CANCELLED' } });
        limit = Decimal.max(D(o?.total_amount), D(h.total_amount as string)).toString();
      }

      await this.advances.record(
        auth,
        holder,
        {
          label: this.cfg.label,
          status: h.status as string,
          converted_doc_type: (h.converted_doc_type as string | null) ?? null,
          customer_master_id: (h.customer_master_id as string | null) ?? null,
          location_master_id: h.location_master_id as string,
          limit_total: limit,
        },
        dto,
        t,
      );
    });

    return this.listAdvances(auth.businessId, id);
  }

  async refundAdvance(auth: BusinessAuthUser, id: string, advanceId: string, dto: { counter_master_id?: string; reason: string }) {
    await this.sequelize.transaction(async (t) => {
      const h = await this.header(auth.businessId, id, t);

      await this.advances.refund(auth, await this.holder(auth.businessId, id, t), advanceId, dto, h.location_master_id as string, t);
    });

    return this.listAdvances(auth.businessId, id);
  }

  // ---------------------------------------------------------------- internals

  private async holder(businessId: string, id: string, t?: Transaction): Promise<AdvanceHolder> {
    return (await this.advances.holderFor(businessId, 'sales_proforma', id, t)) ?? { orderId: null, proformaId: id };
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
   * One register row per proforma. Linked SO = the order it was made from. Invoiced = billed directly or through the
   * delivery challan it was converted to (cancelling a bill / challan clears the link, so a set link is live).
   * Advances: the order's when made from one, else the proforma's own; advance_paid = received less refunds.
   * $1 business, $2 today (IST).
   */
  private registerSql(businessId: string, q: ProformaRegisterFilterDto, status?: string, id?: string) {
    const w = new SqlWhere('h.business_id = $1', businessId, todayIst())
      .add('h.location_master_id = ?', q.location_master_id)
      .add('h.customer_master_id = ?', q.customer_master_id)
      .add('h.proforma_date >= ?::date', q.from)
      .add('h.proforma_date <= ?::date', q.to)
      .add('(h.proforma_num ILIKE ? OR h.customer_name ILIKE ? OR h.customer_gstin ILIKE ? OR so.order_num ILIKE ? OR cm.customer_phone ILIKE ?)', q.search ? `%${q.search.trim()}%` : undefined)
      .add('h.id = ?', id);
    const outer: string[] = [];

    if (status === 'converted') outer.push(`r.lifecycle_status LIKE 'converted_%'`);
    else if (status === 'pending_conversion') outer.push(`r.status = 'posted' AND r.invoice_id IS NULL`);
    else if (status === 'overdue') outer.push('r.overdue');
    else if (status) {
      w.bind.push(status);
      outer.push(`r.lifecycle_status = $${w.bind.length}`);
    }

    const labels = Object.entries(LIFECYCLE_LABEL).map(([k, v]) => `WHEN '${k}' THEN '${v}'`).join(' ');
    const sql = `SELECT r.*, CASE r.lifecycle_status ${labels} END AS status_label FROM (
      SELECT x.*,
             CASE
               WHEN x.status = 'draft' THEN 'draft'
               WHEN x.status = 'cancelled' THEN 'cancelled'
               WHEN x.invoice_id IS NOT NULL THEN 'converted_to_invoice'
               WHEN x.converted_doc_type = 'sales_delivery_challan' THEN 'converted_to_challan'
               WHEN x.advance_paid >= x.advance_requested THEN 'advance_paid'
               WHEN x.advance_paid > 0 THEN 'partially_paid'
               ELSE 'awaiting_advance'
             END AS lifecycle_status,
             (x.status = 'posted' AND x.invoice_id IS NULL AND x.due_date < $2::date AND x.advance_paid < x.advance_requested) AS overdue,
             (x.due_date - $2::date) AS days_to_due
        FROM (
          SELECT h.id, h.sales_proforma_register_code, h.proforma_num, h.proforma_date, h.valid_until AS due_date, h.location_master_id, lm.location_name,
                 h.customer_master_id, h.customer_name, h.customer_gstin, cm.customer_phone, h.sales_agent_master_id, sa.sales_agent_name,
                 li.item_count, li.total_qty, h.taxable_amount, h.total_amount, h.status,
                 h.advance_request_pct, round(h.total_amount * COALESCE(h.advance_request_pct, 100) / 100, 2) AS advance_requested,
                 h.source_doc_type, h.source_doc_id, so.id AS linked_order_id, so.order_num AS linked_order_num, sq.quotation_num AS linked_quotation_num,
                 h.converted_doc_type, h.converted_doc_id, COALESCE(sr.bill_num, dc.challan_num) AS converted_doc_num,
                 COALESCE(sr.id, sr2.id) AS invoice_id, COALESCE(sr.bill_num, sr2.bill_num) AS invoice_num,
                 COALESCE(adv.paid, 0)::numeric(18, 2) AS advance_paid, COALESCE(adv.balance, 0)::numeric(18, 2) AS advance_balance,
                 (so.id IS NOT NULL) AS advance_held_by_order
            FROM salesmgmt.sales_proforma_register h
            LEFT JOIN mastercreations.location_master lm ON lm.business_id = h.business_id AND lm.id = h.location_master_id
            LEFT JOIN customermgmt.customer_master cm ON cm.business_id = h.business_id AND cm.id = h.customer_master_id
            LEFT JOIN salesmgmt.sales_agent_master sa ON sa.business_id = h.business_id AND sa.id = h.sales_agent_master_id
            LEFT JOIN salesmgmt.sales_order_register so ON h.source_doc_type = 'sales_order' AND so.business_id = h.business_id AND so.id = h.source_doc_id
            LEFT JOIN salesmgmt.sales_quotation_register sq ON h.source_doc_type = 'sales_quotation' AND sq.business_id = h.business_id AND sq.id = h.source_doc_id
            LEFT JOIN salesmgmt.sales_register sr ON h.converted_doc_type = 'sales_register' AND sr.business_id = h.business_id AND sr.id = h.converted_doc_id
            LEFT JOIN salesmgmt.sales_delivery_challan_register dc ON h.converted_doc_type = 'sales_delivery_challan' AND dc.business_id = h.business_id AND dc.id = h.converted_doc_id
            LEFT JOIN salesmgmt.sales_register sr2 ON dc.converted_doc_type = 'sales_register' AND sr2.business_id = dc.business_id AND sr2.id = dc.converted_doc_id
            LEFT JOIN LATERAL (
              SELECT count(*)::int AS item_count, COALESCE(sum(d.item_qty), 0) AS total_qty
                FROM salesmgmt.sales_proforma_register_details d
               WHERE d.business_id = h.business_id AND d.sales_proforma_register_id = h.id
            ) li ON true
            LEFT JOIN LATERAL (
              SELECT sum(a.amount - a.refunded_amount) AS paid, sum(a.amount - a.adjusted_amount - a.refunded_amount) AS balance
                FROM salesmgmt.sales_order_advance a
               WHERE a.business_id = h.business_id
                 AND CASE WHEN so.id IS NOT NULL THEN a.sales_order_register_id = so.id
                          ELSE a.sales_order_register_id IS NULL AND a.sales_proforma_register_id = h.id END
            ) adv ON true
           WHERE ${w.sql}
        ) x
    ) r${outer.length ? ` WHERE ${outer.join(' AND ')}` : ''}`;

    return { sql, bind: w.bind };
  }

  private allRows(businessId: string, q: ProformaRegisterQueryDto, limit: number) {
    const { sql, bind } = this.registerSql(businessId, q, q.status);

    return this.sequelize.query<Row>(`${sql} ORDER BY r.proforma_date DESC, r.sales_proforma_register_code DESC LIMIT ${limit}`, { bind, type: QueryTypes.SELECT });
  }

  private async totals(businessId: string, q: ProformaRegisterFilterDto): Promise<Row> {
    const { sql, bind } = this.registerSql(businessId, q);
    const [row] = await this.sequelize.query<Row>(
      `SELECT count(*) FILTER (WHERE x.status IN ('posted', 'cancelled'))::int AS issued_count,
              COALESCE(sum(x.total_amount) FILTER (WHERE x.status = 'posted'), 0) AS issued_value,
              count(*) FILTER (WHERE x.status = 'posted' AND x.advance_paid > 0)::int AS advance_paid_count,
              count(*) FILTER (WHERE x.lifecycle_status = 'partially_paid')::int AS partially_paid_count,
              count(*) FILTER (WHERE x.status = 'posted' AND x.invoice_id IS NULL AND x.advance_paid <= 0)::int AS awaiting_count,
              count(*) FILTER (WHERE x.overdue)::int AS overdue_count,
              count(*) FILTER (WHERE x.status = 'cancelled')::int AS cancelled_count,
              count(*) FILTER (WHERE x.status = 'draft')::int AS draft_count,
              COALESCE(sum(x.advance_paid) FILTER (WHERE x.status = 'posted'), 0) AS advance_collected,
              count(*) FILTER (WHERE x.invoice_id IS NOT NULL)::int AS invoiced_count,
              COALESCE(sum(x.total_amount) FILTER (WHERE x.invoice_id IS NOT NULL), 0) AS invoiced_value,
              count(*) FILTER (WHERE x.status = 'posted' AND x.invoice_id IS NULL)::int AS pending_count,
              COALESCE(sum(x.total_amount) FILTER (WHERE x.status = 'posted' AND x.invoice_id IS NULL), 0) AS pending_value
         FROM (${sql}) x`,
      { bind, type: QueryTypes.SELECT },
    );

    return row;
  }
}
