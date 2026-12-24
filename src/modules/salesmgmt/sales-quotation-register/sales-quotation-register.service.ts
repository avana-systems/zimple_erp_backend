import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException, StreamableFile } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { peekDocNo, salesDocYear } from '../../../common/utils/doc-number.util';
import { assertDocumentStatus, DocumentStatus, todayIst } from '../../../common/utils/document-status.util';
import { D, money } from '../../../common/utils/money.util';
import { toE164 } from '../../../common/utils/phone.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { CustomerNotificationService } from '../../customermgmt/customer-notification/customer-notification.service';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { SalesContextService, SalesSettingRow } from '../sales-document/sales-context.service';
import { SalesLineDto } from '../sales-document/sales-document.dto';
import { SalesDocumentInput, SalesDocumentService, SalesDocWarning, taxSummary } from '../sales-document/sales-document.service';
import {
  QuotationContextQueryDto,
  QuotationRegisterFilterDto,
  QuotationRegisterQueryDto,
  RenewSalesQuotationRegisterDto,
  SendSalesQuotationWhatsAppDto,
} from './sales-quotation-register.dto';

type Row = Record<string, unknown>;

/** Most rows one Excel export / register print returns. */
const EXPORT_LIMIT = 10_000;
const PRINT_LIMIT = 2_000;
/** Used until migration 20261224000100 adds sales_setting.quotation_validity_days. */
const DEFAULT_VALIDITY_DAYS = 14;
const inr = (v: unknown) => `₹${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v))}`;

const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
/** Period to compare against: the previous calendar month(s) for whole-month ranges ("This Month"), otherwise the same number of days just before. */
const previousPeriod = (from: string, to: string) => {
  const end = addDays(to, 1);

  if (from.endsWith('-01') && end.endsWith('-01')) {
    const months = (Number(end.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(end.slice(5, 7)) - Number(from.slice(5, 7));
    const start = new Date(Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1 - months, 1)).toISOString().slice(0, 10);

    return { from: start, to: addDays(from, -1) };
  }

  return { from: addDays(from, -(daysBetween(from, to) + 1)), to: addDays(from, -1) };
};
const pctChange = (now: number | string, before: number | string) => (D(before).isZero() ? null : D(now).minus(before).div(before).times(100).toDecimalPlaces(1).toFixed(1));

/** Quotations (SRD 3.07-3.08) on the shared sales document engine, plus the Quotation Register screen. */
@Injectable()
export class SalesQuotationRegisterService extends SalesDocumentService {
  protected readonly type = 'sales_quotation' as const;

  constructor(
    sales: SalesContextService,
    context: PostingContextService,
    posting: StockPostingService,
    sequelize: Sequelize,
    private readonly customerNotifications: CustomerNotificationService,
  ) {
    super(sales, context, posting, sequelize);
  }

  // ---------------------------------------------------------------- entry screen

  /** Valid until defaults to the quotation date + quotation_validity_days ("14 Days Validity"). */
  protected override applyDefaults(dto: SalesDocumentInput & Row, settings: SalesSettingRow, date: string): void {
    if (!dto.valid_until) dto.valid_until = addDays(date, settings.quotation_validity_days ?? DEFAULT_VALIDITY_DAYS);
    if ((dto.valid_until as string) < date) {
      throw new BadRequestException({ message: 'valid_until cannot be before the quotation date', details: { code: 'INVALID_VALIDITY', field: 'valid_until' } });
    }
  }

  /** "Quotation Details" of a new quotation: the number it will get, date, default validity and terms, pricing rules. */
  async entryContext(businessId: string, q: QuotationContextQueryDto) {
    const settings = await this.sales.settings(businessId);
    const location = await this.context.location(businessId, q.location_master_id);
    const date = q.quotation_date ?? todayIst();
    const year = await this.context.yearFor(businessId, location.legal_entity_master_id, date);
    const validity = settings.quotation_validity_days ?? DEFAULT_VALIDITY_DAYS;

    return {
      location: { id: location.id, location_name: location.location_name, state_code: location.state_code, gstin: location.gstin },
      financial_year: year.fy_label,
      quotation_num_preview: await peekDocNo(this.sequelize, 'salesmgmt.sales_quotation_register', businessId, year.id, this.cfg.prefix, salesDocYear(year.fy_label)),
      quotation_date: date,
      validity_days: validity,
      valid_until: addDays(date, validity),
      terms: settings.quotation_terms ?? null,
      price_includes_tax: settings.price_includes_tax,
      max_line_discount_pct: settings.max_line_discount_pct,
      max_bill_discount_pct: settings.max_bill_discount_pct,
      round_off_to: settings.round_off_to,
    };
  }

  /** Quotation with lines (name, HSN, unit), customer contact / address, salesperson, GST by rate and the register status. */
  override async getDetail(businessId: string, id: string) {
    const detail = (await super.getDetail(businessId, id)) as Row & { lines: Row[] };
    const { sql, bind } = this.registerSql(businessId, { expiring_within_days: 7 }, undefined, id);
    const [[status], [party]] = await Promise.all([
      this.sequelize.query<Row>(sql, { bind, type: QueryTypes.SELECT }),
      this.sequelize.query<Row>(
        `SELECT cm.customer_phone, cm.customer_whatsapp, cm.customer_email, cm.customer_add1, cm.customer_add2, cm.customer_city, cm.customer_pincode,
                cm.customer_tier, cm.customer_credit_limit, sa.sales_agent_name
           FROM (SELECT $2::uuid AS customer_id, $3::uuid AS agent_id) x
           LEFT JOIN customermgmt.customer_master cm ON cm.business_id = $1 AND cm.id = x.customer_id
           LEFT JOIN salesmgmt.sales_agent_master sa ON sa.business_id = $1 AND sa.id = x.agent_id`,
        { bind: [businessId, detail.customer_master_id ?? null, detail.sales_agent_master_id ?? null], type: QueryTypes.SELECT },
      ),
    ]);

    return {
      ...detail,
      ...party,
      lifecycle_status: status?.lifecycle_status ?? detail.status,
      expiring_soon: status?.expiring_soon ?? false,
      days_to_expiry: status?.days_to_expiry ?? null,
      converted_doc_num: status?.converted_doc_num ?? null,
      item_count: detail.lines.length,
      total_qty: detail.lines.reduce((acc, l) => acc.plus(l.item_qty as string), D(0)).toFixed(3),
      tax_summary: taxSummary(detail.lines),
    };
  }

  /** "Send WhatsApp": the quotation summary to the customer's WhatsApp (or `to`), recorded in the customer message log. */
  async sendWhatsApp(auth: BusinessAuthUser, id: string, dto: SendSalesQuotationWhatsAppDto) {
    const q = (await this.getDetail(auth.businessId, id)) as Row & { lines: Row[] };

    assertDocumentStatus(q as unknown as { status: string }, [DocumentStatus.Posted], 'send');
    if (!q.customer_master_id) {
      throw new BadRequestException({ message: 'Pick a customer to send the quotation to', details: { code: 'CUSTOMER_REQUIRED', field: 'customer_master_id' } });
    }

    const own = (q.customer_whatsapp as string | null) ?? (q.customer_phone ? toE164(q.customer_phone as string) : null);
    const to = dto.to ? toE164(dto.to) : own;

    if (!to) {
      throw new BadRequestException({
        message: dto.to ? 'Invalid WhatsApp number' : 'The customer has no WhatsApp number',
        details: { code: dto.to ? 'PHONE_INVALID' : 'WHATSAPP_MISSING', field: 'to' },
      });
    }

    const [{ business_name }] = await this.sequelize.query<{ business_name: string }>('SELECT business_name FROM mastercreations.business_master WHERE id = $1', {
      bind: [auth.businessId],
      type: QueryTypes.SELECT,
    });
    const shown = q.lines.slice(0, 20).map((l) => `${l.line_no}. ${l.item_name} x ${D(l.item_qty as string).toString()} ${l.item_unit_name ?? ''} @ ${inr(l.item_sale_rate)} = ${inr(l.item_row_total)}`);
    const gst = D(q.cgst_amount as string).plus(q.sgst_amount as string).plus(q.igst_amount as string).plus(q.cess_amount as string);
    const text = [
      `${business_name}: Quotation ${q.quotation_num}`,
      `Dear ${q.customer_name}, thank you for your enquiry${q.reference_no ? ` (${q.reference_no})` : ''}.`,
      `Date: ${q.quotation_date}${q.valid_until ? ` | Valid until: ${q.valid_until}` : ''}`,
      '',
      ...shown,
      ...(q.lines.length > shown.length ? [`... and ${q.lines.length - shown.length} more items`] : []),
      '',
      `Taxable value: ${inr(q.taxable_amount)}`,
      `GST: ${inr(gst)}`,
      `Grand total: ${inr(q.total_amount)} (inclusive of all taxes)`,
      ...(q.comments ? ['', String(q.comments)] : []),
    ].join('\n');
    const outcome = await this.customerNotifications.send({
      businessId: auth.businessId,
      customerId: q.customer_master_id as string,
      type: 'quotation',
      periodKey: `manual:${id}:${new Date().toISOString()}`,
      to,
      text,
      template: { key: 'quotation', params: [String(q.customer_name), business_name, String(q.quotation_num), inr(q.total_amount), String(q.valid_until ?? '-')] },
      actorId: auth.actorId,
    });

    if (outcome.status === 'failed') {
      throw new ServiceUnavailableException({ message: 'WhatsApp message could not be sent; try again', details: { code: 'NOTIFICATION_FAILED' } });
    }

    return { quotation_id: id, quotation_num: q.quotation_num, sent_to: to, ...outcome };
  }

  // ---------------------------------------------------------------- register screen

  /** Register rows: customer GSTIN / phone, validity, items / qty, salesperson and the derived status. */
  register(businessId: string, q: QuotationRegisterQueryDto) {
    const { sql, bind } = this.registerSql(businessId, q, q.status);

    return sqlPage(this.sequelize, sql, bind, 'r.quotation_date DESC, r.sales_quotation_register_code DESC', q.page, q.pageSize);
  }

  /** Summary tiles: quotes issued and quoted value (with change against the previous period), conversion, expiring soon, open pipeline. */
  async summary(businessId: string, q: QuotationRegisterFilterDto) {
    const current = await this.totals(businessId, q);
    const prevPeriod = q.from && q.to ? previousPeriod(q.from, q.to) : null;
    const previous: Row | null = prevPeriod ? await this.totals(businessId, { ...q, ...prevPeriod }) : null;

    const issued = Number(current.issued_count);

    return {
      period: { from: q.from ?? null, to: q.to ?? null },
      total_quotations: issued,
      total_quotations_change_pct: previous ? pctChange(issued, previous.issued_count as number) : null,
      total_quoted_value: money(current.issued_value as string),
      total_quoted_value_change_pct: previous ? pctChange(current.issued_value as string, previous.issued_value as string) : null,
      converted_count: Number(current.converted_count),
      converted_pct: issued ? D(current.converted_count as number).div(issued).times(100).toDecimalPlaces(1).toFixed(1) : '0.0',
      expiring_soon_count: Number(current.expiring_soon_count),
      expiring_within_days: q.expiring_within_days,
      open_count: Number(current.open_count),
      open_pipeline_value: money(current.open_value as string),
      expired_count: Number(current.expired_count),
      draft_count: Number(current.draft_count),
      previous_period: prevPeriod,
    };
  }

  /** "Export Excel": every matching row as a CSV that Excel opens directly (UTF-8 with BOM so ₹ and names survive). */
  async exportCsv(businessId: string, q: QuotationRegisterQueryDto): Promise<StreamableFile> {
    const rows = await this.allRows(businessId, q, EXPORT_LIMIT);
    const header = ['Quotation No', 'Quotation Date', 'Reference', 'Customer', 'GSTIN', 'Phone', 'Salesperson', 'Valid Until', 'Items', 'Qty', 'Quoted Total', 'Status', 'Converted To'];
    const cell = (v: unknown) => {
      const s = v === null || v === undefined ? '' : String(v);

      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = rows.map((r) =>
      [
        r.quotation_num, r.quotation_date, r.reference_no, r.customer_name, r.customer_gstin, r.customer_phone, r.sales_agent_name, r.valid_until,
        r.item_count, r.total_qty, r.total_amount, r.lifecycle_status, r.converted_doc_num,
      ].map(cell).join(','),
    );
    const csv = `﻿${[header.join(','), ...lines].join('\r\n')}\r\n`;

    return new StreamableFile(Buffer.from(csv, 'utf8'), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="quotation-register-${q.from ?? 'all'}-${q.to ?? todayIst()}.csv"`,
    });
  }

  /** "Print Register": business header, the filtered rows and their totals for a printable register. */
  async registerPrint(businessId: string, q: QuotationRegisterQueryDto) {
    const rows = await this.allRows(businessId, q, PRINT_LIMIT);
    const [seller] = await this.sequelize.query<Row>(
      `SELECT b.business_name, l.location_name, l.address, l.city, l.pin, l.state_code, l.phone, g.gstin
         FROM mastercreations.business_master b
         LEFT JOIN mastercreations.location_master l ON l.business_id = b.id AND l.id = $2
         LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
        WHERE b.id = $1`,
      { bind: [businessId, q.location_master_id ?? null], type: QueryTypes.SELECT },
    );

    return {
      seller,
      filters: { from: q.from ?? null, to: q.to ?? null, status: q.status ?? null, sales_agent_master_id: q.sales_agent_master_id ?? null, search: q.search ?? null },
      rows,
      totals: {
        count: rows.length,
        total_qty: rows.reduce((s, r) => s.plus(r.total_qty as string), D(0)).toFixed(3),
        total_amount: money(rows.reduce((s, r) => s.plus(r.total_amount as string), D(0))),
      },
      truncated: rows.length === PRINT_LIMIT,
      generated_at: new Date().toISOString(),
    };
  }

  /** Quotation print / PDF payload: seller, quotation with lines, GST summary by rate. */
  async print(businessId: string, id: string) {
    const quotation = await this.getDetail(businessId, id);
    const [seller] = await this.sequelize.query<Row>(
      `SELECT b.business_name, l.location_name, l.address, l.city, l.pin, l.state_code, l.phone, g.gstin
         FROM mastercreations.business_master b
         JOIN mastercreations.location_master l ON l.business_id = b.id AND l.id = $2
         LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
        WHERE b.id = $1`,
      { bind: [businessId, (quotation as Row).location_master_id], type: QueryTypes.SELECT },
    );
    const taxSummary = await this.sequelize.query(
      `SELECT item_gst_rate AS gst_rate, sum(taxable_value) AS taxable_value, sum(cgst_amount) AS cgst_amount, sum(sgst_amount) AS sgst_amount,
              sum(igst_amount) AS igst_amount, sum(cess_amount) AS cess_amount
         FROM salesmgmt.sales_quotation_register_details WHERE business_id = $1 AND sales_quotation_register_id = $2 GROUP BY item_gst_rate ORDER BY item_gst_rate`,
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );

    return { seller, quotation, tax_summary: taxSummary };
  }

  /**
   * "Renew Quote": copies a posted quotation that has not been converted (typically an expired one) into a new quotation
   * dated today, keeping the quoted rates unless reprice is set. The old quotation is marked renewed and links to the new one;
   * cancelling the new quotation frees the old one again.
   */
  async renew(auth: BusinessAuthUser, id: string, dto: RenewSalesQuotationRegisterDto) {
    const { newId, warnings } = await this.sequelize.transaction(async (t) => {
      const h = await this.header(auth.businessId, id, t);

      assertDocumentStatus(h as { status: string }, [DocumentStatus.Posted], 'renew');
      if (h.converted_doc_id) {
        throw new ConflictException({ message: 'Quotation is already converted or renewed', details: { code: 'ALREADY_CONVERTED', converted_doc_type: h.converted_doc_type } });
      }

      const lines = await this.sequelize.query<Row>(
        'SELECT * FROM salesmgmt.sales_quotation_register_details WHERE business_id = $1 AND sales_quotation_register_id = $2 ORDER BY line_no',
        { bind: [auth.businessId, id], type: QueryTypes.SELECT, transaction: t },
      );
      const date = dto.quotation_date ?? todayIst();
      const validity = h.valid_until ? daysBetween(h.quotation_date as string, h.valid_until as string) : null;
      const validUntil = dto.valid_until ?? (validity !== null ? addDays(date, validity) : undefined);

      if (validUntil && validUntil < date) {
        throw new BadRequestException({ message: 'valid_until cannot be before the quotation date', details: { code: 'INVALID_VALIDITY', field: 'valid_until' } });
      }

      const input: SalesDocumentInput & { quotation_date: string; valid_until?: string; reference_no?: string } = {
        location_master_id: h.location_master_id as string,
        customer_master_id: (h.customer_master_id as string | null) ?? undefined,
        customer_name: h.customer_master_id ? undefined : ((h.customer_name as string | null) ?? undefined),
        sales_agent_master_id: (h.sales_agent_master_id as string | null) ?? undefined,
        other_charges: h.other_charges as string,
        other_discounts: h.other_discounts as string,
        comments: (h.comments as string | null) ?? undefined,
        quotation_date: date,
        valid_until: validUntil,
        reference_no: (h.reference_no as string | null) ?? undefined,
        lines: lines.map((l): SalesLineDto => {
          const pct = D(l.discount_pct as string);

          return {
            item_master_id: l.item_master_id as string,
            item_child_barcode_id: dto.reprice ? undefined : ((l.item_child_barcode_id as string | null) ?? undefined),
            item_qty: l.item_qty as string,
            item_sale_rate: dto.reprice ? undefined : (l.item_sale_rate as string),
            discount_pct: pct.gt(0) ? pct.toString() : undefined,
            discount_amount: pct.gt(0) || D(l.discount_amount as string).lte(0) ? undefined : (l.discount_amount as string),
            item_tax_master_id: (l.item_tax_master_id as string | null) ?? undefined,
            source_line_id: l.id as string,
          };
        }),
      };
      const createdId = await this.save(auth, null, input, t);

      await this.sequelize.query(
        `UPDATE salesmgmt.sales_quotation_register SET source_doc_type = 'sales_quotation', source_doc_id = $3, updated_at = now() WHERE business_id = $1 AND id = $2`,
        { bind: [auth.businessId, createdId, id], transaction: t },
      );
      await this.sequelize.query(
        `UPDATE salesmgmt.sales_quotation_register SET converted_doc_type = 'sales_quotation', converted_doc_id = $3, updated_at = now() WHERE business_id = $1 AND id = $2`,
        { bind: [auth.businessId, id, createdId], transaction: t },
      );

      const result: SalesDocWarning[] = dto.post ? await this.postInTransaction(auth, createdId, t) : [];

      return { newId: createdId, warnings: result };
    });

    return { ...(await this.getDetail(auth.businessId, newId)), renewed_from_id: id, warnings };
  }

  // ---------------------------------------------------------------- internals

  /**
   * One register row per quotation with its derived status. Business dates are IST, so "today" is bound rather than CURRENT_DATE.
   * A quotation's converted_doc_* is cleared when the converted document is cancelled, so a set link always means an active conversion.
   */
  private registerSql(businessId: string, q: QuotationRegisterFilterDto, status?: string, id?: string) {
    const w = new SqlWhere('h.business_id = $1', businessId, todayIst(), q.expiring_within_days ?? 7)
      .add('h.location_master_id = ?', q.location_master_id)
      .add('h.customer_master_id = ?', q.customer_master_id)
      .add('h.sales_agent_master_id = ?', q.sales_agent_master_id)
      .add('h.quotation_date >= ?::date', q.from)
      .add('h.quotation_date <= ?::date', q.to)
      .add('(h.quotation_num ILIKE ? OR h.customer_name ILIKE ? OR h.customer_gstin ILIKE ? OR cm.customer_phone ILIKE ? OR h.reference_no ILIKE ?)', q.search ? `%${q.search.trim()}%` : undefined)
      .add('h.id = ?', id);
    const outer: string[] = [];

    if (status === 'converted') outer.push(`r.lifecycle_status LIKE 'converted_%'`);
    else if (status === 'expiring_soon') outer.push('r.expiring_soon');
    else if (status) {
      w.bind.push(status);
      outer.push(`r.lifecycle_status = $${w.bind.length}`);
    }

    const sql = `SELECT r.* FROM (
      SELECT h.id, h.sales_quotation_register_code, h.quotation_num, h.quotation_date, h.valid_until, h.reference_no, h.location_master_id, lm.location_name,
             h.customer_master_id, h.customer_name, h.customer_gstin, cm.customer_phone, h.sales_agent_master_id, sa.sales_agent_name,
             li.item_count, li.total_qty, h.taxable_amount, h.total_amount, h.status,
             CASE
               WHEN h.status = 'draft' THEN 'draft'
               WHEN h.status = 'cancelled' THEN 'cancelled'
               WHEN h.converted_doc_type = 'sales_register' THEN 'converted_to_invoice'
               WHEN h.converted_doc_type = 'sales_order' THEN 'converted_to_order'
               WHEN h.converted_doc_type = 'sales_proforma' THEN 'converted_to_proforma'
               WHEN h.converted_doc_type = 'sales_quotation' THEN 'renewed'
               WHEN h.valid_until < $2::date THEN 'expired'
               ELSE 'open'
             END AS lifecycle_status,
             (h.status = 'posted' AND h.converted_doc_id IS NULL AND h.valid_until BETWEEN $2::date AND $2::date + $3::int) AS expiring_soon,
             (h.valid_until - $2::date) AS days_to_expiry,
             h.converted_doc_type, h.converted_doc_id,
             COALESCE(so.order_num, pf.proforma_num, sr.bill_num, rq.quotation_num) AS converted_doc_num,
             h.source_doc_type, h.source_doc_id
        FROM salesmgmt.sales_quotation_register h
        LEFT JOIN mastercreations.location_master lm ON lm.business_id = h.business_id AND lm.id = h.location_master_id
        LEFT JOIN customermgmt.customer_master cm ON cm.business_id = h.business_id AND cm.id = h.customer_master_id
        LEFT JOIN salesmgmt.sales_agent_master sa ON sa.business_id = h.business_id AND sa.id = h.sales_agent_master_id
        LEFT JOIN salesmgmt.sales_order_register so ON h.converted_doc_type = 'sales_order' AND so.business_id = h.business_id AND so.id = h.converted_doc_id
        LEFT JOIN salesmgmt.sales_proforma_register pf ON h.converted_doc_type = 'sales_proforma' AND pf.business_id = h.business_id AND pf.id = h.converted_doc_id
        LEFT JOIN salesmgmt.sales_register sr ON h.converted_doc_type = 'sales_register' AND sr.business_id = h.business_id AND sr.id = h.converted_doc_id
        LEFT JOIN salesmgmt.sales_quotation_register rq ON h.converted_doc_type = 'sales_quotation' AND rq.business_id = h.business_id AND rq.id = h.converted_doc_id
        LEFT JOIN LATERAL (
          SELECT count(*)::int AS item_count, COALESCE(sum(d.item_qty), 0) AS total_qty
            FROM salesmgmt.sales_quotation_register_details d
           WHERE d.business_id = h.business_id AND d.sales_quotation_register_id = h.id
        ) li ON true
       WHERE ${w.sql}
    ) r${outer.length ? ` WHERE ${outer.join(' AND ')}` : ''}`;

    return { sql, bind: w.bind };
  }

  private allRows(businessId: string, q: QuotationRegisterQueryDto, limit: number) {
    const { sql, bind } = this.registerSql(businessId, q, q.status);

    return this.sequelize.query<Row>(`${sql} ORDER BY r.quotation_date DESC, r.sales_quotation_register_code DESC LIMIT ${limit}`, { bind, type: QueryTypes.SELECT });
  }

  /** Issued = posted (open, expired, converted or renewed); a renewed quote's value is left out so it is not counted twice. */
  private async totals(businessId: string, q: QuotationRegisterFilterDto): Promise<Row> {
    const { sql, bind } = this.registerSql(businessId, q);
    const [row] = await this.sequelize.query<Row>(
      `SELECT count(*) FILTER (WHERE x.status = 'posted')::int AS issued_count,
              COALESCE(sum(x.total_amount) FILTER (WHERE x.status = 'posted' AND x.lifecycle_status <> 'renewed'), 0) AS issued_value,
              count(*) FILTER (WHERE x.lifecycle_status LIKE 'converted_%')::int AS converted_count,
              count(*) FILTER (WHERE x.lifecycle_status = 'open' AND x.expiring_soon)::int AS expiring_soon_count,
              count(*) FILTER (WHERE x.lifecycle_status = 'open')::int AS open_count,
              COALESCE(sum(x.total_amount) FILTER (WHERE x.lifecycle_status = 'open'), 0) AS open_value,
              count(*) FILTER (WHERE x.lifecycle_status = 'expired')::int AS expired_count,
              count(*) FILTER (WHERE x.lifecycle_status = 'draft')::int AS draft_count
         FROM (${sql}) x`,
      { bind, type: QueryTypes.SELECT },
    );

    return row;
  }
}
