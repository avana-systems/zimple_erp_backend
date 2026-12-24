import { BadRequestException, ConflictException, Injectable, NotFoundException, StreamableFile } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, money, qty } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { addDays, csvFile, pctChange, previousPeriod } from '../../../common/utils/register.util';
import { PurchaseOrderRegisterFilterDto, PurchaseOrderRegisterQueryDto } from './purchase-order-register.dto';
import { orderLineBalances } from './purchase-order-fulfilment.util';

type Row = Record<string, unknown>;

const EXPORT_LIMIT = 10_000;
const PRINT_LIMIT = 2_000;

/** Register status → label shown in the STATUS column. */
export const PO_STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  pending_approval: 'Pending Approval',
  open: 'Issued / Open',
  partially_received: 'Partial GRN',
  received: 'GRN Received · To Bill',
  closed: 'Billed & Closed',
  cancelled: 'Cancelled',
};

/**
 * Purchase Order Register & Procurement Ledger: register rows with delivery / billing progress, the KPI tiles,
 * Export Excel, Print Register, and the "Receive GRN" / "Receive Balance" GRN draft.
 *
 * Progress is per item, in paid quantity (free quantity apart): received = posted GRN lines of the order + posted bills of
 * the order made without a GRN; billed = posted bill lines of the order; each capped at the ordered quantity of the item.
 */
@Injectable()
export class PurchaseOrderLedgerService {
  constructor(private readonly sequelize: Sequelize) {}

  /** Register rows: PO no / date, supplier + GSTIN, expected delivery, items / units, total, status (+ GRN %), actions. */
  register(businessId: string, q: PurchaseOrderRegisterQueryDto) {
    const { sql, bind } = this.registerSql(businessId, q, q.status);

    return sqlPage(this.sequelize, sql, bind, 'r.purchase_order_date DESC, r.purchase_order_register_code DESC', q.page, q.pageSize);
  }

  /**
   * Tiles: TOTAL PURCHASE ORDERS and TOTAL ORDERED PROCUREMENT VALUE (issued orders) with change vs the previous period;
   * GRN Received (count and % of issued), Pending Delivery, Overdue; Open Commitments (value still to receive) and
   * Estimated Input GST. Drafts, pending approvals and cancelled orders are counted apart.
   */
  async summary(businessId: string, q: PurchaseOrderRegisterFilterDto) {
    const range = this.period(q);
    const current = await this.totals(businessId, { ...q, ...range, period: undefined });
    const prevRange = range.from && range.to ? previousPeriod(range.from, range.to) : null;
    const previous = prevRange ? await this.totals(businessId, { ...q, ...prevRange, period: undefined }) : null;
    const n = (k: string) => Number(current[k] ?? 0);
    const issued = n('issued_count');

    return {
      period: { from: range.from ?? null, to: range.to ?? null },
      total_orders: issued,
      total_orders_change_pct: previous ? pctChange(issued, previous.issued_count as number) : null,
      total_value: money(current.issued_value as string),
      total_value_change_pct: previous ? pctChange(current.issued_value as string, previous.issued_value as string) : null,
      grn_received_count: n('received_count'),
      grn_received_pct: issued ? D(n('received_count')).div(issued).times(100).toFixed(1) : null,
      pending_delivery_count: n('pending_delivery_count'),
      overdue_count: n('overdue_count'),
      open_count: n('open_count'),
      partially_received_count: n('partial_count'),
      received_unbilled_count: n('received_unbilled_count'),
      closed_count: n('closed_count'),
      draft_count: n('draft_count'),
      pending_approval_count: n('pending_approval_count'),
      cancelled_count: n('cancelled_count'),
      open_commitments: money(current.open_commitments as string),
      estimated_input_gst: money(current.input_gst as string),
      open_input_gst: money(current.open_input_gst as string),
      previous_period: prevRange,
    };
  }

  /** "Export Excel": the filtered register as CSV (opens in Excel). */
  async exportCsv(businessId: string, q: PurchaseOrderRegisterQueryDto): Promise<StreamableFile> {
    const rows = await this.allRows(businessId, q, EXPORT_LIMIT);
    const range = this.period(q);
    const nums = (v: unknown, k: string) => ((v as Row[] | null) ?? []).map((x) => x[k]).join(' ');

    return csvFile(
      ['PO No', 'PO Date', 'Supplier', 'GSTIN', 'Location', 'Expected Delivery', 'Items', 'Ordered Qty', 'Units', 'Received Qty', 'Received %', 'Billed Qty',
        'Taxable', 'Input GST', 'PO Total', 'Open Value', 'Status', 'Overdue Days', 'Payment Terms', 'GRNs', 'Bills'],
      rows.map((r) => [
        r.purchase_order_no, r.purchase_order_date, r.supplier_name, r.supplier_gstin, r.location_name, r.expected_date, r.item_count, r.ordered_qty, r.total_units,
        r.received_qty, r.received_pct, r.billed_qty, r.taxable_amount, r.input_gst, r.net_amount, r.pending_value, r.status_label, r.days_overdue ?? '',
        r.payment_terms, nums(r.grns, 'purchase_challan_no'), nums(r.bills, 'purchase_entry_no'),
      ]),
      `purchase-order-register-${range.from ?? 'all'}-${range.to ?? todayIst()}.csv`,
    );
  }

  /** "Print Register": business header, the filtered rows and their totals. */
  async registerPrint(businessId: string, q: PurchaseOrderRegisterQueryDto) {
    const rows = await this.allRows(businessId, q, PRINT_LIMIT);
    const range = this.period(q);
    const sum = (k: string) => money(rows.reduce((acc, r) => acc.plus(r[k] as string), D(0)));
    const [buyer] = await this.sequelize.query<Row>(
      `SELECT b.business_name, l.location_name, l.address, l.city, l.pin, l.state_code, l.phone, g.gstin
         FROM mastercreations.business_master b
         LEFT JOIN mastercreations.location_master l ON l.business_id = b.id AND l.id = $2
         LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
        WHERE b.id = $1`,
      { bind: [businessId, q.location_master_id ?? null], type: QueryTypes.SELECT },
    );

    return {
      buyer,
      filters: { ...range, status: q.status ?? null, account_master_id: q.account_master_id ?? null, search: q.search ?? null },
      rows,
      totals: { count: rows.length, taxable_amount: sum('taxable_amount'), input_gst: sum('input_gst'), net_amount: sum('net_amount'), pending_value: sum('pending_value') },
      truncated: rows.length === PRINT_LIMIT,
      generated_at: new Date().toISOString(),
    };
  }

  /** One register row (same shape as the list), e.g. to refresh a row after an action. */
  async row(businessId: string, id: string) {
    const { sql, bind } = this.registerSql(businessId, {}, undefined, id);
    const [row] = await this.sequelize.query<Row>(sql, { bind, type: QueryTypes.SELECT });

    if (!row) throw new NotFoundException({ message: 'Purchase order not found', details: { code: 'NOT_FOUND' } });

    return row;
  }

  /**
   * "Receive GRN" / "Receive Balance": a POST /purchase-challans body for what is still to receive, line by line
   * (ordered − received on live GRNs and on bills made without a GRN, drafts included so a draft GRN is not offered twice).
   * Rates, MRP, sale rate and GST come from the order; batch / expiry are to be filled in at the dock.
   */
  async grnDraft(businessId: string, orderId: string) {
    const [h] = await this.sequelize.query<Row>(
      `SELECT h.id, h.status, h.purchase_order_no, h.purchase_order_date, h.expected_date, h.location_master_id, h.account_master_id, a.acc_name AS supplier_name
         FROM purchasemgmt.purchase_order_register h
         JOIN accounts.accounts_master a ON a.business_id = h.business_id AND a.id = h.account_master_id
        WHERE h.business_id = $1 AND h.id = $2`,
      { bind: [businessId, orderId], type: QueryTypes.SELECT },
    );

    if (!h) throw new NotFoundException({ message: 'Purchase order not found', details: { code: 'NOT_FOUND' } });
    if (h.status !== 'posted') throw new BadRequestException({ message: 'Only an issued purchase order can be received', details: { code: 'LINKED_DOCUMENT_NOT_POSTED' } });

    const [balances, lines] = await Promise.all([
      orderLineBalances(this.sequelize, businessId, orderId),
      this.sequelize.query<Row>(
        `SELECT d.id, d.line_no, d.item_master_id, d.item_barcode, d.item_child_free_qty, d.item_child_purchase_rate, d.item_child_mrp, d.item_child_sales_rate,
                d.discount_pct, d.item_tax_master_id, d.gst_rate, im.item_name, im.item_master_product_code, h.item_hsn, u.item_unit_name,
                im.item_is_batch_tracked, im.item_is_expiry_tracked, im.item_is_serial_tracked
           FROM purchasemgmt.purchase_order_register_details d
           JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
           LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
           LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
          WHERE d.business_id = $1 AND d.purchase_order_register_id = $2 ORDER BY d.line_no`,
        { bind: [businessId, orderId], type: QueryTypes.SELECT },
      ),
    ]);
    const byLine = new Map(balances.map((b) => [b.purchase_order_register_details_id, b]));
    const open = lines.filter((l) => D(byLine.get(l.id as string)?.balance_qty).gt(0));

    if (!open.length) throw new ConflictException({ message: `${h.purchase_order_no} is fully received`, details: { code: 'NOTHING_TO_RECEIVE' } });

    const partial = balances.some((b) => D(b.received_qty).gt(0));

    return {
      action: partial ? 'receive_balance' : 'receive_grn',
      action_label: partial ? 'Receive Balance' : 'Receive GRN',
      purchase_order_no: h.purchase_order_no,
      supplier_name: h.supplier_name,
      expected_date: h.expected_date,
      body: {
        purchase_order_register_id: h.id,
        location_master_id: h.location_master_id,
        account_master_id: h.account_master_id,
        purchase_challan_date: todayIst(),
        lines: open.map((l) => {
          const b = byLine.get(l.id as string)!;
          // A part receipt takes the free quantity only on the first GRN.
          const free = D(b.received_qty).gt(0) ? '0.000' : qty(l.item_child_free_qty as string);

          return {
            purchase_order_register_details_id: l.id,
            item_master_id: l.item_master_id,
            item_barcode: l.item_barcode ?? undefined,
            item_child_qty: b.balance_qty,
            item_child_free_qty: free,
            item_child_purchase_rate: l.item_child_purchase_rate,
            item_child_mrp: l.item_child_mrp ?? undefined,
            item_child_sales_rate: l.item_child_sales_rate ?? undefined,
            discount_pct: D(l.discount_pct as string).gt(0) ? l.discount_pct : undefined,
            item_tax_master_id: l.item_tax_master_id ?? undefined,
          };
        }),
      },
      /** Screen facts per line (not part of the body). */
      lines: open.map((l) => {
        const b = byLine.get(l.id as string)!;

        return {
          purchase_order_register_details_id: l.id,
          line_no: l.line_no,
          item_name: l.item_name,
          item_master_product_code: l.item_master_product_code,
          item_hsn: l.item_hsn,
          item_unit_name: l.item_unit_name,
          gst_rate: l.gst_rate,
          ordered_qty: b.ordered_qty,
          received_qty: b.received_qty,
          balance_qty: b.balance_qty,
          needs_batch: !!l.item_is_batch_tracked,
          needs_expiry: !!l.item_is_expiry_tracked,
          needs_serials: !!l.item_is_serial_tracked,
        };
      }),
    };
  }

  // ---------------------------------------------------------------- internals

  /** Today / This Week (Mon–Sun) / This Month in IST, else from / to as given. */
  private period(q: PurchaseOrderRegisterFilterDto): { from?: string; to?: string } {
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

  private async totals(businessId: string, q: PurchaseOrderRegisterFilterDto): Promise<Row> {
    const { sql, bind } = this.registerSql(businessId, q);
    const [row] = await this.sequelize.query<Row>(
      `SELECT count(*) FILTER (WHERE r.status = 'posted')::int AS issued_count,
              COALESCE(sum(r.net_amount) FILTER (WHERE r.status = 'posted'), 0) AS issued_value,
              count(*) FILTER (WHERE r.register_status IN ('received', 'closed'))::int AS received_count,
              count(*) FILTER (WHERE r.register_status IN ('open', 'partially_received') AND NOT r.overdue)::int AS pending_delivery_count,
              count(*) FILTER (WHERE r.overdue)::int AS overdue_count,
              count(*) FILTER (WHERE r.register_status = 'open')::int AS open_count,
              count(*) FILTER (WHERE r.register_status = 'partially_received')::int AS partial_count,
              count(*) FILTER (WHERE r.register_status = 'received')::int AS received_unbilled_count,
              count(*) FILTER (WHERE r.register_status = 'closed')::int AS closed_count,
              count(*) FILTER (WHERE r.register_status = 'draft')::int AS draft_count,
              count(*) FILTER (WHERE r.register_status = 'pending_approval')::int AS pending_approval_count,
              count(*) FILTER (WHERE r.register_status = 'cancelled')::int AS cancelled_count,
              COALESCE(sum(r.pending_value) FILTER (WHERE r.register_status IN ('open', 'partially_received')), 0) AS open_commitments,
              COALESCE(sum(r.input_gst::numeric) FILTER (WHERE r.status = 'posted'), 0) AS input_gst,
              COALESCE(sum(r.pending_input_gst) FILTER (WHERE r.register_status IN ('open', 'partially_received')), 0) AS open_input_gst
         FROM (${sql}) r`,
      { bind, type: QueryTypes.SELECT },
    );

    return row;
  }

  private async allRows(businessId: string, q: PurchaseOrderRegisterQueryDto, limit: number) {
    const { sql, bind } = this.registerSql(businessId, q, q.status);

    return this.sequelize.query<Row>(`${sql} ORDER BY r.purchase_order_date DESC, r.purchase_order_register_code DESC LIMIT ${limit}`, { bind, type: QueryTypes.SELECT });
  }

  /** $1 business, $2 today (IST). */
  private registerSql(businessId: string, q: PurchaseOrderRegisterFilterDto, status?: string, id?: string) {
    const range = this.period(q);
    const w = new SqlWhere('h.business_id = $1', businessId, todayIst())
      .add('h.location_master_id = ?', q.location_master_id)
      .add('h.account_master_id = ?', q.account_master_id)
      .add('h.purchase_order_date >= ?::date', range.from)
      .add('h.purchase_order_date <= ?::date', range.to)
      .add('(h.purchase_order_no ILIKE ? OR a.acc_name ILIKE ? OR h.supplier_gstin ILIKE ? OR a.acc_gstin ILIKE ?)', q.search ? `%${q.search.trim()}%` : undefined)
      .add('h.id = ?', id);
    const outer: string[] = [];

    if (status === 'overdue') outer.push('r.overdue');
    else if (status === 'pending_delivery') outer.push(`r.register_status IN ('open', 'partially_received') AND NOT r.overdue`);
    else if (status === 'active') outer.push(`r.status = 'posted' AND r.register_status <> 'closed'`);
    else if (status) {
      w.bind.push(status);
      outer.push(`r.register_status = $${w.bind.length}`);
    }

    const labels = Object.entries(PO_STATUS_LABEL).map(([k, v]) => `WHEN '${k}' THEN '${v}'`).join(' ');
    const docs = (table: string, no: string, date: string) =>
      `(SELECT COALESCE(json_agg(json_build_object('id', c.id, '${no}', c.${no}, '${date}', c.${date}, 'status', c.status, 'net_amount', c.net_amount::text)
                                 ORDER BY c.${date}, c.${table}_code), '[]'::json)
          FROM purchasemgmt.${table} c WHERE c.business_id = h.business_id AND c.purchase_order_register_id = h.id AND c.status <> 'cancelled')`;
    const sql = `SELECT r.*,
             CASE r.register_status ${labels} END
               || CASE WHEN r.register_status = 'partially_received' THEN ' (' || round(r.received_pct)::text || '%)' ELSE '' END AS status_label,
             (r.status = 'draft') AS can_edit,
             (r.status = 'draft' AND r.approval_state IN ('not_required', 'approved')) AS can_issue,
             (r.status = 'posted' AND r.received_qty < r.ordered_qty) AS can_receive,
             CASE WHEN r.status = 'posted' AND r.received_qty = 0 THEN 'Receive GRN'
                  WHEN r.status = 'posted' AND r.received_qty < r.ordered_qty THEN 'Receive Balance' END AS receive_action,
             (r.status = 'posted' AND r.billed_qty < r.ordered_qty) AS can_bill,
             (r.status <> 'cancelled' AND json_array_length(r.grns) = 0 AND json_array_length(r.bills) = 0) AS can_cancel
        FROM (
          SELECT x.*,
                 CASE
                   WHEN x.status = 'cancelled' THEN 'cancelled'
                   WHEN x.status = 'draft' AND x.approval_request_status = 'pending' THEN 'pending_approval'
                   WHEN x.status = 'draft' THEN 'draft'
                   WHEN x.ordered_qty > 0 AND x.billed_qty >= x.ordered_qty THEN 'closed'
                   WHEN x.ordered_qty > 0 AND x.received_qty >= x.ordered_qty THEN 'received'
                   WHEN x.received_qty > 0 THEN 'partially_received'
                   ELSE 'open'
                 END AS register_status,
                 CASE WHEN x.ordered_qty > 0 THEN round(x.received_qty / x.ordered_qty * 100, 1) ELSE 0 END AS received_pct,
                 CASE WHEN x.ordered_qty > 0 THEN round(x.billed_qty / x.ordered_qty * 100, 1) ELSE 0 END AS billed_pct,
                 (x.status = 'posted' AND x.received_qty < x.ordered_qty AND x.expected_date < $2::date) AS overdue,
                 CASE WHEN x.status = 'posted' AND x.received_qty < x.ordered_qty AND x.expected_date < $2::date THEN $2::date - x.expected_date END AS days_overdue,
                 CASE
                   WHEN x.status <> 'draft' THEN NULL
                   WHEN x.approval_rule_min IS NULL THEN 'not_required'
                   WHEN x.approval_request_status = 'approved' AND x.approval_request_amount >= x.net_amount THEN 'approved'
                   WHEN x.approval_request_status = 'approved' THEN 'stale'
                   ELSE COALESCE(x.approval_request_status, 'not_requested')
                 END AS approval_state
            FROM (
              SELECT h.id, h.purchase_order_register_code, h.purchase_order_no, h.purchase_order_date, h.expected_date, h.payment_terms, h.payment_terms_days,
                     h.location_master_id, lm.location_name, h.account_master_id, a.acc_name AS supplier_name, COALESCE(h.supplier_gstin, a.acc_gstin) AS supplier_gstin,
                     h.is_inter_state, h.taxable_amount::text AS taxable_amount, (h.cgst_amount + h.sgst_amount + h.igst_amount + h.cess_amount)::text AS input_gst,
                     h.net_amount, h.status, h.posted_at, h.remarks, h.created_at,
                     COALESCE(f.item_count, 0) AS item_count, COALESCE(f.ordered_qty, 0) AS ordered_qty, COALESCE(f.total_units, 0) AS total_units,
                     COALESCE(f.received_qty, 0) AS received_qty, COALESCE(f.billed_qty, 0) AS billed_qty,
                     round(COALESCE(f.pending_value, 0), 2) AS pending_value, round(COALESCE(f.pending_tax, 0), 2) AS pending_input_gst,
                     ap.status AS approval_request_status, ap.amount AS approval_request_amount,
                     (SELECT min(ru.min_amount) FROM purchasemgmt.purchase_approval_rule ru
                       WHERE ru.business_id = h.business_id AND ru.document_type = 'purchase_order' AND ru.is_active AND ru.min_amount <= h.net_amount) AS approval_rule_min,
                     ${docs('purchase_challan_register', 'purchase_challan_no', 'purchase_challan_date')} AS grns,
                     ${docs('purchase_invoice_register', 'purchase_entry_no', 'purchase_invoice_date')} AS bills
                FROM purchasemgmt.purchase_order_register h
                JOIN accounts.accounts_master a ON a.business_id = h.business_id AND a.id = h.account_master_id
                LEFT JOIN mastercreations.location_master lm ON lm.business_id = h.business_id AND lm.id = h.location_master_id
                LEFT JOIN LATERAL (
                  SELECT sum(o.lines)::int AS item_count, sum(o.q) AS ordered_qty, sum(o.units) AS total_units,
                         sum(LEAST(o.q, COALESCE(rc.q, 0))) AS received_qty, sum(LEAST(o.q, COALESCE(bl.q, 0))) AS billed_qty,
                         sum(CASE WHEN o.q > 0 THEN (o.q - LEAST(o.q, COALESCE(rc.q, 0))) * o.v / o.q ELSE 0 END) AS pending_value,
                         sum(CASE WHEN o.q > 0 THEN (o.q - LEAST(o.q, COALESCE(rc.q, 0))) * o.tax / o.q ELSE 0 END) AS pending_tax
                    FROM (SELECT d.item_master_id, count(*) AS lines, sum(d.item_child_qty) AS q, sum(d.item_child_qty + d.item_child_free_qty) AS units,
                                 sum(d.line_total) AS v, sum(d.cgst_amount + d.sgst_amount + d.igst_amount + d.cess_amount) AS tax
                            FROM purchasemgmt.purchase_order_register_details d
                           WHERE d.business_id = h.business_id AND d.purchase_order_register_id = h.id
                           GROUP BY d.item_master_id) o
                    LEFT JOIN LATERAL (
                      SELECT sum(z.qty) AS q FROM (
                        SELECT cd.item_child_qty AS qty
                          FROM purchasemgmt.purchase_challan_register_details cd
                          JOIN purchasemgmt.purchase_challan_register c ON c.business_id = cd.business_id AND c.id = cd.purchase_challan_register_id
                         WHERE c.business_id = h.business_id AND c.purchase_order_register_id = h.id AND c.status = 'posted' AND cd.item_master_id = o.item_master_id
                        UNION ALL
                        SELECT idt.item_child_qty
                          FROM purchasemgmt.purchase_invoice_register_details idt
                          JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = idt.business_id AND i.id = idt.purchase_invoice_register_id
                         WHERE i.business_id = h.business_id AND i.purchase_order_register_id = h.id AND i.status = 'posted'
                           AND i.purchase_challan_register_id IS NULL AND idt.item_master_id = o.item_master_id) z) rc ON true
                    LEFT JOIN LATERAL (
                      SELECT sum(idt.item_child_qty) AS q
                        FROM purchasemgmt.purchase_invoice_register_details idt
                        JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = idt.business_id AND i.id = idt.purchase_invoice_register_id
                       WHERE i.business_id = h.business_id AND i.purchase_order_register_id = h.id AND i.status = 'posted' AND idt.item_master_id = o.item_master_id) bl ON true
                ) f ON true
                LEFT JOIN LATERAL (
                  SELECT r.status, r.amount FROM purchasemgmt.purchase_approval_request r
                   WHERE r.business_id = h.business_id AND r.document_type = 'purchase_order' AND r.document_id = h.id AND r.status <> 'cancelled'
                   ORDER BY r.created_at DESC LIMIT 1) ap ON true
               WHERE ${w.sql}
            ) x
        ) r${outer.length ? ` WHERE ${outer.join(' AND ')}` : ''}`;

    return { sql, bind: w.bind };
  }
}
