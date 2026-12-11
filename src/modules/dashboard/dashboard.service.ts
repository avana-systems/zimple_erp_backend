import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../common/auth/auth-user.interface';
import { todayIst } from '../../common/utils/document-status.util';
import { D, Decimal, Num, money, qty } from '../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../common/utils/sql-page.util';
import { DashboardExpiryQueryDto, DashboardListQueryDto, DashboardQueryDto, DashboardSalesFeedQueryDto, SetDailyTargetDto } from './dashboard.dto';

type Row = Record<string, unknown>;

/** Bills at or above this value need an e-way bill (CGST rule 138, goods movement). */
const EWAY_THRESHOLD = 50000;
/** Achievement at or above this % of the pro-rata daily target is "Optimal", below it "Review Target". */
const TARGET_OK_PCT = 90;
/** A stock alert is "Critical" when on hand is at or below this share of the minimum, otherwise "Warning". */
const CRITICAL_SHARE = 0.5;

const pct = (part: Num, whole: Num): string | null => (D(whole).isZero() ? null : D(part).div(D(whole)).times(100).toFixed(1));

/**
 * LokaERP Dashboard: read-only KPIs over the sales, purchase, stock and GST registers. Every call takes an optional
 * location (none = whole business) and an as-of date (default today IST). Figures with no source yet (EBITDA, GSTR
 * filing state, gate-in time, GSP sync time) come back as null with the reason in `not_available`.
 */
@Injectable()
export class DashboardService {
  constructor(private readonly sequelize: Sequelize) {}

  private select<T extends object = Row>(sql: string, bind: unknown[]): Promise<T[]> {
    return this.sequelize.query<T>(sql, { bind, type: QueryTypes.SELECT });
  }

  private async one<T extends object = Row>(sql: string, bind: unknown[]): Promise<T> {
    // Aggregates always return a row; for lookups the caller checks for undefined.
    return (await this.select<T>(sql, bind))[0];
  }

  /** Checks the location belongs to the business; returns it with its GST registration. */
  private async location(businessId: string, id?: string) {
    if (!id) return null;

    const row = await this.one<{ id: string; location_name: string; state_code: string; legal_entity_master_id: string; gstin: string | null; einvoice_enabled: boolean | null; ewaybill_enabled: boolean | null }>(
      `SELECT l.id, l.location_name, l.state_code, l.legal_entity_master_id, g.gstin, g.einvoice_enabled, g.ewaybill_enabled
         FROM mastercreations.location_master l
         LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
        WHERE l.business_id = $1 AND l.id = $2`,
      [businessId, id],
    );

    if (!row) throw new BadRequestException({ message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND' } });

    return row;
  }

  /**
   * Header + KPI cards + "Fast Action Hub": financial year / quarter and period, today's sales vs the same weekday
   * last week with the tender split, inward purchases, margin, debtors / creditors ageing, GST collected, ITC by
   * GSTR-2B state, e-way / e-invoice compliance, and the alerts (ITC mismatch, stock buffer, expiring stock).
   */
  async overview(auth: BusinessAuthUser, q: DashboardQueryDto) {
    const businessId = auth.businessId;
    const date = q.date ?? todayIst();
    const location = await this.location(businessId, q.location_master_id);
    const bind = [businessId, location?.id ?? null, date];
    const locSales = '($2::uuid IS NULL OR s.location_master_id = $2)';
    const month = `date_trunc('month', $3::date)::date`;

    const [
      [year],
      sales,
      returns,
      tenders,
      margin,
      marginByCategory,
      purchases,
      itc,
      itcIssues,
      debtors,
      creditors,
      quarantine,
      compliance,
      alerts,
      locations,
    ] = await Promise.all([
      this.select<{ fy_label: string; start_date: string; end_date: string; status: string }>(
        `SELECT y.fy_label, y.start_date, y.end_date, y.status FROM accounts.financial_year y
          WHERE y.business_id = $1 AND $3::date BETWEEN y.start_date AND y.end_date
            AND ($2::uuid IS NULL OR y.legal_entity_master_id = (SELECT legal_entity_master_id FROM mastercreations.location_master WHERE business_id = $1 AND id = $2))
          ORDER BY y.start_date LIMIT 1`,
        bind,
      ),
      this.one<Record<string, string>>(
        `SELECT count(*) FILTER (WHERE s.business_date = $3::date)::int AS bills_today,
                COALESCE(sum(s.total_amount) FILTER (WHERE s.business_date = $3::date), 0) AS gross_today,
                COALESCE(sum(s.total_amount) FILTER (WHERE s.business_date = $3::date - 7), 0) AS gross_prev,
                COALESCE(sum(s.total_amount) FILTER (WHERE s.business_date >= ${month}), 0) AS gross_mtd,
                COALESCE(sum(s.taxable_amount) FILTER (WHERE s.business_date = $3::date), 0) AS taxable_today,
                COALESCE(sum(s.cgst_amount) FILTER (WHERE s.business_date = $3::date), 0) AS cgst_today,
                COALESCE(sum(s.sgst_amount) FILTER (WHERE s.business_date = $3::date), 0) AS sgst_today,
                COALESCE(sum(s.igst_amount) FILTER (WHERE s.business_date = $3::date), 0) AS igst_today,
                COALESCE(sum(s.cess_amount) FILTER (WHERE s.business_date = $3::date), 0) AS cess_today,
                COALESCE(sum(s.cgst_amount + s.sgst_amount + s.igst_amount + s.cess_amount) FILTER (WHERE s.business_date >= ${month}), 0) AS tax_mtd,
                COALESCE(sum(s.balance_due) FILTER (WHERE s.business_date = $3::date), 0) AS credit_today
           FROM salesmgmt.sales_register s
          WHERE s.business_id = $1 AND ${locSales} AND s.status = 'posted'
            AND s.business_date BETWEEN LEAST(${month}, $3::date - 7) AND $3::date`,
        bind,
      ),
      this.one<Record<string, string>>(
        `SELECT COALESCE(sum(r.total_amount) FILTER (WHERE r.business_date = $3::date), 0) AS today,
                COALESCE(sum(r.total_amount) FILTER (WHERE r.business_date = $3::date - 7), 0) AS prev,
                COALESCE(sum(r.total_amount) FILTER (WHERE r.business_date >= ${month}), 0) AS mtd,
                COALESCE(sum(r.cgst_amount + r.sgst_amount + r.igst_amount + r.cess_amount) FILTER (WHERE r.business_date = $3::date), 0) AS tax_today,
                COALESCE(sum(r.cgst_amount + r.sgst_amount + r.igst_amount + r.cess_amount) FILTER (WHERE r.business_date >= ${month}), 0) AS tax_mtd
           FROM salesmgmt.sales_return_register r
          WHERE r.business_id = $1 AND ($2::uuid IS NULL OR r.location_master_id = $2) AND r.status = 'posted'
            AND r.business_date BETWEEN LEAST(${month}, $3::date - 7) AND $3::date`,
        bind,
      ),
      // Tenders of today's bills (collections against older credit bills excluded); credit = what is left on account.
      this.select<{ mop_type: string; amount: string }>(
        `SELECT p.mop_type, sum(m.mop_id_amount) AS amount
           FROM salesmgmt.sales_register_mop m
           JOIN salesmgmt.sales_register s ON s.business_id = m.business_id AND s.id = m.sales_register_id
           JOIN accounts.mode_of_payment p ON p.business_id = m.business_id AND p.id = m.mode_of_payment_id
          WHERE m.business_id = $1 AND ${locSales} AND s.status = 'posted' AND s.business_date = $3::date AND NOT m.is_collection
          GROUP BY p.mop_type`,
        bind,
      ),
      // Realised margin MTD: taxable value − purchase cost of the lots sold, net of returns.
      this.one<{ revenue: string; cost: string }>(
        `SELECT COALESCE(sum(x.revenue), 0) AS revenue, COALESCE(sum(x.cost), 0) AS cost FROM (
           SELECT d.taxable_value AS revenue, d.item_pur_rate * d.item_qty AS cost
             FROM salesmgmt.sales_register_details d JOIN salesmgmt.sales_register s ON s.business_id = d.business_id AND s.id = d.sales_register_id
            WHERE d.business_id = $1 AND ${locSales} AND s.status = 'posted' AND s.business_date BETWEEN ${month} AND $3::date
           UNION ALL
           SELECT -d.taxable_value, -d.item_pur_rate * d.item_qty
             FROM salesmgmt.sales_return_register_details d JOIN salesmgmt.sales_return_register s ON s.business_id = d.business_id AND s.id = d.sales_return_register_id
            WHERE d.business_id = $1 AND ${locSales} AND s.status = 'posted' AND s.business_date BETWEEN ${month} AND $3::date) x`,
        bind,
      ),
      this.select<{ item_category_id: string | null; item_category_name: string | null; revenue: string; cost: string }>(
        `SELECT c.id AS item_category_id, c.item_category_name, sum(x.revenue) AS revenue, sum(x.cost) AS cost FROM (
           SELECT d.item_master_id, d.taxable_value AS revenue, d.item_pur_rate * d.item_qty AS cost
             FROM salesmgmt.sales_register_details d JOIN salesmgmt.sales_register s ON s.business_id = d.business_id AND s.id = d.sales_register_id
            WHERE d.business_id = $1 AND ${locSales} AND s.status = 'posted' AND s.business_date BETWEEN ${month} AND $3::date
           UNION ALL
           SELECT d.item_master_id, -d.taxable_value, -d.item_pur_rate * d.item_qty
             FROM salesmgmt.sales_return_register_details d JOIN salesmgmt.sales_return_register s ON s.business_id = d.business_id AND s.id = d.sales_return_register_id
            WHERE d.business_id = $1 AND ${locSales} AND s.status = 'posted' AND s.business_date BETWEEN ${month} AND $3::date) x
           JOIN inventorymgmt.item_master im ON im.business_id = $1 AND im.id = x.item_master_id
           LEFT JOIN inventorymgmt.item_category c ON c.business_id = im.business_id AND c.id = im.item_category_id
          GROUP BY c.id, c.item_category_name ORDER BY sum(x.revenue) DESC`,
        bind,
      ),
      this.one<Record<string, string>>(
        `SELECT (SELECT count(*)::int FROM purchasemgmt.purchase_invoice_register i
                  WHERE i.business_id = $1 AND ($2::uuid IS NULL OR i.location_master_id = $2) AND i.status = 'posted' AND i.purchase_invoice_date = $3::date) AS invoices_today,
                (SELECT COALESCE(sum(i.net_amount), 0) FROM purchasemgmt.purchase_invoice_register i
                  WHERE i.business_id = $1 AND ($2::uuid IS NULL OR i.location_master_id = $2) AND i.status = 'posted' AND i.purchase_invoice_date = $3::date) AS amount_today,
                (SELECT COALESCE(sum(i.net_amount), 0) FROM purchasemgmt.purchase_invoice_register i
                  WHERE i.business_id = $1 AND ($2::uuid IS NULL OR i.location_master_id = $2) AND i.status = 'posted' AND i.purchase_invoice_date BETWEEN ${month} AND $3::date) AS amount_mtd,
                (SELECT count(*)::int FROM purchasemgmt.purchase_challan_register c
                  WHERE c.business_id = $1 AND ($2::uuid IS NULL OR c.location_master_id = $2) AND c.status = 'posted' AND c.purchase_challan_date = $3::date) AS grns_today,
                (SELECT COALESCE(sum(r.net_amount), 0) FROM purchasemgmt.purchase_returns_register r
                  WHERE r.business_id = $1 AND ($2::uuid IS NULL OR r.location_master_id = $2) AND r.status = 'posted' AND r.purchase_returns_date = $3::date) AS returns_today,
                (SELECT COALESCE(sum(r.net_amount), 0) FROM purchasemgmt.purchase_returns_register r
                  WHERE r.business_id = $1 AND ($2::uuid IS NULL OR r.location_master_id = $2) AND r.status = 'posted' AND r.purchase_returns_date BETWEEN ${month} AND $3::date) AS returns_mtd`,
        bind,
      ),
      // Input tax on this month's posted bills, by GSTR-2B match state.
      this.select<{ itc_status: string; bills: number; tax: string }>(
        `SELECT i.itc_status, count(*)::int AS bills, sum(i.cgst_amount + i.sgst_amount + i.igst_amount + i.cess_amount) AS tax
           FROM purchasemgmt.purchase_invoice_register i
          WHERE i.business_id = $1 AND ($2::uuid IS NULL OR i.location_master_id = $2) AND i.status = 'posted'
            AND i.purchase_invoice_date BETWEEN ${month} AND $3::date
          GROUP BY i.itc_status`,
        bind,
      ),
      // Open ITC problems (any date): bills in mismatch or missing from GSTR-2B, per supplier.
      this.select<{ account_master_id: string; supplier_name: string; itc_status: string; bills: number; tax: string }>(
        `SELECT i.account_master_id, a.acc_name AS supplier_name, i.itc_status, count(*)::int AS bills,
                sum(i.cgst_amount + i.sgst_amount + i.igst_amount + i.cess_amount) AS tax
           FROM purchasemgmt.purchase_invoice_register i
           JOIN accounts.accounts_master a ON a.business_id = i.business_id AND a.id = i.account_master_id
          WHERE i.business_id = $1 AND ($2::uuid IS NULL OR i.location_master_id = $2) AND i.status = 'posted'
            AND i.itc_status IN ('mismatch', 'not_in_2b') AND i.purchase_invoice_date <= $3::date
          GROUP BY i.account_master_id, a.acc_name, i.itc_status ORDER BY 5 DESC`,
        bind,
      ),
      // Receivables: unpaid balance of posted bills, aged on bill date.
      this.one<Record<string, string>>(
        `SELECT count(DISTINCT s.customer_master_id)::int AS parties, count(*)::int AS bills, COALESCE(sum(s.balance_due), 0) AS total,
                COALESCE(sum(s.balance_due) FILTER (WHERE $3::date - s.business_date <= 15), 0) AS d0_15,
                COALESCE(sum(s.balance_due) FILTER (WHERE $3::date - s.business_date BETWEEN 16 AND 30), 0) AS d16_30,
                COALESCE(sum(s.balance_due) FILTER (WHERE $3::date - s.business_date BETWEEN 31 AND 60), 0) AS d31_60,
                COALESCE(sum(s.balance_due) FILTER (WHERE $3::date - s.business_date BETWEEN 61 AND 90), 0) AS d61_90,
                COALESCE(sum(s.balance_due) FILTER (WHERE $3::date - s.business_date > 90), 0) AS d90_plus,
                COALESCE(sum(s.balance_due) FILTER (WHERE $3::date - s.business_date > 30), 0) AS over_30,
                COALESCE(sum(s.balance_due) FILTER (WHERE s.business_date + COALESCE(c.customer_credit_days, 0) < $3::date), 0) AS overdue
           FROM salesmgmt.sales_register s
           LEFT JOIN customermgmt.customer_master c ON c.business_id = s.business_id AND c.id = s.customer_master_id
          WHERE s.business_id = $1 AND ${locSales} AND s.status = 'posted' AND s.balance_due > 0 AND s.business_date <= $3::date`,
        bind,
      ),
      // Payables: net − posted returns − allocated payments per posted bill, bucketed on due date.
      this.one<Record<string, string>>(
        `WITH open_bills AS (
           SELECT i.account_master_id, COALESCE(i.due_date, i.purchase_invoice_date) AS due,
                  i.net_amount
                  - COALESCE((SELECT sum(r.net_amount) FROM purchasemgmt.purchase_returns_register r
                               WHERE r.business_id = i.business_id AND r.purchase_invoice_register_id = i.id AND r.status = 'posted'), 0)
                  - COALESCE((SELECT sum(al.amount) FROM purchasemgmt.supplier_payment_allocation al
                                JOIN purchasemgmt.supplier_payment p ON p.business_id = al.business_id AND p.id = al.supplier_payment_id
                               WHERE al.business_id = i.business_id AND al.purchase_invoice_register_id = i.id AND p.status = 'posted'), 0) AS outstanding
             FROM purchasemgmt.purchase_invoice_register i
            WHERE i.business_id = $1 AND ($2::uuid IS NULL OR i.location_master_id = $2) AND i.status = 'posted')
         SELECT count(DISTINCT account_master_id)::int AS suppliers, count(*)::int AS bills, COALESCE(sum(outstanding), 0) AS total,
                COALESCE(sum(outstanding) FILTER (WHERE due < $3::date), 0) AS overdue,
                COALESCE(sum(outstanding) FILTER (WHERE due BETWEEN $3::date AND $3::date + 7), 0) AS due_7,
                COALESCE(sum(outstanding) FILTER (WHERE due BETWEEN $3::date AND $3::date + 15), 0) AS due_15,
                COALESCE(sum(outstanding) FILTER (WHERE due BETWEEN $3::date + 16 AND $3::date + 30), 0) AS due_16_30,
                COALESCE(sum(outstanding) FILTER (WHERE due > $3::date + 30), 0) AS due_later
           FROM open_bills WHERE outstanding > 0`,
        bind,
      ),
      this.one<{ records: number; qty: string }>(
        `SELECT count(*)::int AS records, COALESCE(sum(q.item_qty - q.released_qty - q.written_off_qty), 0) AS qty
           FROM inventorymgmt.stock_quarantine q
          WHERE q.business_id = $1 AND ($2::uuid IS NULL OR q.location_master_id = $2) AND q.status = 'quarantined'`,
        [businessId, location?.id ?? null],
      ),
      // MTD e-way bill (bills ≥ threshold) and e-invoice (B2B bills at e-invoice-enabled GSTINs) coverage.
      this.one<Record<string, number>>(
        `SELECT count(*) FILTER (WHERE s.total_amount >= ${EWAY_THRESHOLD})::int AS eway_required,
                count(*) FILTER (WHERE s.total_amount >= ${EWAY_THRESHOLD} AND s.eway_bill_no IS NOT NULL)::int AS eway_generated,
                count(*) FILTER (WHERE s.customer_gstin IS NOT NULL AND g.einvoice_enabled)::int AS einvoice_required,
                count(*) FILTER (WHERE s.customer_gstin IS NOT NULL AND g.einvoice_enabled AND s.irn IS NOT NULL)::int AS einvoice_generated
           FROM salesmgmt.sales_register s
           JOIN mastercreations.location_master l ON l.business_id = s.business_id AND l.id = s.location_master_id
           LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
          WHERE s.business_id = $1 AND ${locSales} AND s.status = 'posted' AND s.business_date BETWEEN ${month} AND $3::date`,
        bind,
      ),
      Promise.all([this.stockAlertRows(businessId, location?.id ?? null), this.expiringSummary(businessId, location?.id ?? null, date, 0, 60)]),
      this.one<{ total: number }>(`SELECT count(*)::int AS total FROM mastercreations.location_master WHERE business_id = $1 AND is_active`, [businessId]),
    ]);

    const netToday = D(sales.gross_today).minus(returns.today);
    const netPrev = D(sales.gross_prev).minus(returns.prev);
    const tenderTotal = tenders.reduce((a, t) => a.plus(t.amount), D(sales.credit_today));
    const tenderRows = [...tenders.map((t) => ({ mop_type: t.mop_type, amount: money(t.amount) })), ...(D(sales.credit_today).gt(0) ? [{ mop_type: 'credit', amount: money(sales.credit_today) }] : [])]
      .map((t) => ({ ...t, share_pct: pct(t.amount, tenderTotal) }))
      .sort((a, b) => D(b.amount).comparedTo(a.amount));
    const itcBy = (statuses: string[]) => itc.filter((r) => statuses.includes(r.itc_status)).reduce((a, r) => a.plus(r.tax), D(0));
    const [stockAlerts, expiring] = alerts;
    const itcIssueTax = itcIssues.reduce((a, r) => a.plus(r.tax), D(0));
    const quarter = year ? Math.floor(((Number(date.slice(0, 4)) - Number(year.start_date.slice(0, 4))) * 12 + Number(date.slice(5, 7)) - Number(year.start_date.slice(5, 7))) / 3) + 1 : null;

    return {
      as_of: date,
      period: { from: `${date.slice(0, 8)}01`, to: date },
      scope: location
        ? { location_master_id: location.id, location_name: location.location_name, gstin: location.gstin, einvoice_enabled: !!location.einvoice_enabled, ewaybill_enabled: !!location.ewaybill_enabled }
        : { location_master_id: null, location_name: null, active_locations: locations.total },
      financial_year: year ? { fy_label: year.fy_label, start_date: year.start_date, end_date: year.end_date, status: year.status, quarter, quarter_label: `Q${quarter}` } : null,
      sales: {
        bills_today: Number(sales.bills_today),
        gross_today: money(sales.gross_today),
        returns_today: money(returns.today),
        net_today: money(netToday),
        net_same_day_last_week: money(netPrev),
        change_pct: pct(netToday.minus(netPrev), netPrev),
        net_mtd: money(D(sales.gross_mtd).minus(returns.mtd)),
        tenders: tenderRows,
      },
      purchases: {
        invoices_today: Number(purchases.invoices_today),
        grns_today: Number(purchases.grns_today),
        consignments_today: Number(purchases.invoices_today) + Number(purchases.grns_today),
        amount_today: money(purchases.amount_today),
        amount_mtd: money(purchases.amount_mtd),
        returns_today: money(purchases.returns_today),
        returns_mtd: money(purchases.returns_mtd),
        quarantine: { batches: quarantine.records, qty: qty(quarantine.qty) },
      },
      margin: {
        revenue_mtd: money(margin.revenue),
        cost_mtd: money(margin.cost),
        gross_margin_mtd: money(D(margin.revenue).minus(margin.cost)),
        margin_pct: pct(D(margin.revenue).minus(margin.cost), margin.revenue),
        by_category: marginByCategory.map((c) => ({
          item_category_id: c.item_category_id,
          item_category_name: c.item_category_name ?? 'Uncategorised',
          revenue: money(c.revenue),
          gross_margin: money(D(c.revenue).minus(c.cost)),
          margin_pct: pct(D(c.revenue).minus(c.cost), c.revenue),
        })),
        ebitda: null,
      },
      tax: {
        today: {
          cgst: money(sales.cgst_today),
          sgst: money(sales.sgst_today),
          igst: money(sales.igst_today),
          cess: money(sales.cess_today),
          output_tax: money(D(sales.cgst_today).plus(sales.sgst_today).plus(sales.igst_today).plus(sales.cess_today).minus(returns.tax_today)),
        },
        output_tax_mtd: money(D(sales.tax_mtd).minus(returns.tax_mtd)),
        itc_mtd: {
          available: money(itcBy(['matched'])),
          pending_2b: money(itcBy(['pending'])),
          on_hold: money(itcBy(['mismatch', 'not_in_2b'])),
          not_applicable: money(itcBy(['not_applicable'])),
        },
      },
      debtors: {
        parties: Number(debtors.parties),
        bills: Number(debtors.bills),
        total: money(debtors.total),
        over_30_days: money(debtors.over_30),
        overdue_by_credit_terms: money(debtors.overdue),
        ageing: { d0_15: money(debtors.d0_15), d16_30: money(debtors.d16_30), d31_60: money(debtors.d31_60), d61_90: money(debtors.d61_90), d90_plus: money(debtors.d90_plus) },
      },
      creditors: {
        suppliers: Number(creditors.suppliers),
        bills: Number(creditors.bills),
        total: money(creditors.total),
        overdue: money(creditors.overdue),
        due_this_week: money(creditors.due_7),
        due_within_15_days: money(creditors.due_15),
        due_16_30_days: money(creditors.due_16_30),
        due_later: money(creditors.due_later),
      },
      compliance: {
        eway: { required: compliance.eway_required, generated: compliance.eway_generated, compliance_pct: pct(compliance.eway_generated, compliance.eway_required) },
        einvoice: { required: compliance.einvoice_required, generated: compliance.einvoice_generated, compliance_pct: pct(compliance.einvoice_generated, compliance.einvoice_required) },
        gstr1: null,
        gstr3b: null,
        gsp: { configured: false, last_synced_at: null },
      },
      alerts: {
        itc_reconciliation: {
          bills: itcIssues.reduce((a, r) => a + r.bills, 0),
          tax_at_risk: money(itcIssueTax),
          suppliers: itcIssues.slice(0, 5).map((r) => ({ account_master_id: r.account_master_id, supplier_name: r.supplier_name, itc_status: r.itc_status, bills: r.bills, tax: money(r.tax) })),
        },
        stock_buffer: {
          items: stockAlerts.length,
          critical: stockAlerts.filter((a) => a.severity === 'critical').length,
        },
        expiring_60_days: expiring,
      },
      not_available: {
        ebitda: 'No GL / expense postings yet',
        gstr1: 'GSTR filing state needs a GSP',
        gstr3b: 'GSTR filing state needs a GSP',
        avg_gate_in_time: 'Gate-in time is not recorded on GRNs',
        gsp_sync: 'No GSP connected; e-invoice / e-way details are entered manually',
      },
    };
  }

  /** "Multi-Entity & Depot Performance Ledger": one row per active location. */
  async locations(auth: BusinessAuthUser, q: DashboardQueryDto) {
    const date = q.date ?? todayIst();
    const rows = await this.select<Record<string, string | null>>(
      `SELECT l.id AS location_master_id, l.location_master_code, l.location_name, l.state_code, st.state_name, g.gstin, lt.location_type_name,
              l.daily_sales_target,
              COALESCE((SELECT sum(s.total_amount) FROM salesmgmt.sales_register s
                         WHERE s.business_id = l.business_id AND s.location_master_id = l.id AND s.status = 'posted' AND s.business_date = $2::date), 0)
              - COALESCE((SELECT sum(r.total_amount) FROM salesmgmt.sales_return_register r
                         WHERE r.business_id = l.business_id AND r.location_master_id = l.id AND r.status = 'posted' AND r.business_date = $2::date), 0) AS net_today,
              COALESCE((SELECT sum(s.total_amount) FROM salesmgmt.sales_register s
                         WHERE s.business_id = l.business_id AND s.location_master_id = l.id AND s.status = 'posted'
                           AND s.business_date BETWEEN date_trunc('month', $2::date)::date AND $2::date), 0)
              - COALESCE((SELECT sum(r.total_amount) FROM salesmgmt.sales_return_register r
                         WHERE r.business_id = l.business_id AND r.location_master_id = l.id AND r.status = 'posted'
                           AND r.business_date BETWEEN date_trunc('month', $2::date)::date AND $2::date), 0) AS net_mtd,
              COALESCE((SELECT sum(s.cgst_amount + s.sgst_amount + s.igst_amount + s.cess_amount) FROM salesmgmt.sales_register s
                         WHERE s.business_id = l.business_id AND s.location_master_id = l.id AND s.status = 'posted'
                           AND s.business_date BETWEEN date_trunc('month', $2::date)::date AND $2::date), 0)
              - COALESCE((SELECT sum(r.cgst_amount + r.sgst_amount + r.igst_amount + r.cess_amount) FROM salesmgmt.sales_return_register r
                         WHERE r.business_id = l.business_id AND r.location_master_id = l.id AND r.status = 'posted'
                           AND r.business_date BETWEEN date_trunc('month', $2::date)::date AND $2::date), 0) AS gst_mtd,
              COALESCE((SELECT sum(sr.item_qty * sr.item_pur_rate) FROM inventorymgmt.stock_register sr
                         WHERE sr.business_id = l.business_id AND sr.location_master_id = l.id AND sr.item_qty > 0), 0) AS stock_value,
              COALESCE((SELECT -sum(sl.value) FROM inventorymgmt.stock_ledger sl
                         WHERE sl.business_id = l.business_id AND sl.location_master_id = l.id
                           AND (sl.movement_type IN ('sale', 'sales_return')
                                OR (sl.movement_type = 'reversal' AND EXISTS (SELECT 1 FROM inventorymgmt.stock_ledger o WHERE o.business_id = sl.business_id
                                                                               AND o.id = sl.reverses_id AND o.movement_type IN ('sale', 'sales_return'))))
                           AND sl.movement_date > $2::date - 30 AND sl.movement_date <= $2::date), 0) AS cogs_30d,
              COALESCE((SELECT sum(s.balance_due) FROM salesmgmt.sales_register s
                         WHERE s.business_id = l.business_id AND s.location_master_id = l.id AND s.status = 'posted' AND s.balance_due > 0), 0) AS outstanding
         FROM mastercreations.location_master l
         LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
         LEFT JOIN mastercreations.location_type lt ON lt.business_id = l.business_id AND lt.id = l.location_type_id
         LEFT JOIN main.central_data_state st ON st.state_code = l.state_code
        WHERE l.business_id = $1 AND l.is_active AND ($3::uuid IS NULL OR l.id = $3)
        ORDER BY l.location_master_code`,
      [auth.businessId, date, q.location_master_id ?? null],
    );
    const daysElapsed = Number(date.slice(8, 10));

    const locations = rows.map((r) => {
      const target = r.daily_sales_target ? D(r.daily_sales_target) : null;
      const achievement = target && target.gt(0) ? pct(r.net_mtd, target.times(daysElapsed)) : null;
      // Stock turn: last 30 days' cost of goods sold, annualised, over today's stock at cost.
      const turn = D(r.stock_value).gt(0) ? D(r.cogs_30d).times(365).div(30).div(D(r.stock_value)).toFixed(1) : null;

      return {
        location_master_id: r.location_master_id,
        location_master_code: r.location_master_code,
        location_name: r.location_name,
        location_type_name: r.location_type_name,
        state_code: r.state_code,
        state_name: r.state_name,
        gstin: r.gstin,
        daily_sales_target: target ? money(target) : null,
        net_today: money(r.net_today),
        net_mtd: money(r.net_mtd),
        gst_mtd: money(r.gst_mtd),
        achievement_pct: achievement,
        stock_value: money(r.stock_value),
        stock_turn: turn,
        outstanding: money(r.outstanding),
        health: achievement === null ? 'no_target' : Number(achievement) >= TARGET_OK_PCT ? 'optimal' : 'review_target',
      };
    });

    return {
      as_of: date,
      days_elapsed: daysElapsed,
      totals: {
        net_mtd: money(locations.reduce((a, l) => a.plus(l.net_mtd), D(0))),
        gst_mtd: money(locations.reduce((a, l) => a.plus(l.gst_mtd), D(0))),
        outstanding: money(locations.reduce((a, l) => a.plus(l.outstanding), D(0))),
      },
      locations,
    };
  }

  /** "Review Target": sets a location's daily net sales target (null clears it). */
  async setDailyTarget(auth: BusinessAuthUser, locationId: string, dto: SetDailyTargetDto) {
    if (dto.daily_sales_target !== null && D(dto.daily_sales_target).lt(0)) {
      throw new BadRequestException({ message: 'daily_sales_target cannot be negative', details: { code: 'INVALID_TARGET' } });
    }

    const [rows] = await this.sequelize.query(
      `UPDATE mastercreations.location_master SET daily_sales_target = $3, updated_by = $4, updated_at = now(), version = version + 1
        WHERE business_id = $1 AND id = $2 RETURNING id, location_name, daily_sales_target`,
      { bind: [auth.businessId, locationId, dto.daily_sales_target === null ? null : money(dto.daily_sales_target), auth.actorId] },
    );
    const row = (rows as Row[])[0];

    if (!row) throw new NotFoundException({ message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND' } });

    return row;
  }

  private async stockAlertRows(businessId: string, locationId: string | null) {
    const rows = await this.select<Record<string, string | null>>(
      `WITH last_buy AS (
         SELECT DISTINCT ON (d.item_master_id) d.item_master_id, h.account_master_id
           FROM purchasemgmt.purchase_invoice_register_details d
           JOIN purchasemgmt.purchase_invoice_register h ON h.business_id = d.business_id AND h.id = d.purchase_invoice_register_id
          WHERE d.business_id = $1 AND h.status = 'posted'
          ORDER BY d.item_master_id, h.purchase_invoice_date DESC, h.purchase_invoice_register_code DESC)
       SELECT r.item_master_id, im.item_name, im.item_master_code, im.item_master_product_code, h.item_hsn, u.item_unit_name,
              r.location_master_id, l.location_name, r.min_qty, r.reorder_qty, r.lead_time_days,
              COALESCE((SELECT sum(s.item_qty) FROM inventorymgmt.stock_register s
                         WHERE s.business_id = r.business_id AND s.item_master_id = r.item_master_id AND s.location_master_id = r.location_master_id), 0) AS on_hand,
              COALESCE(r.preferred_supplier_id, lb.account_master_id) AS supplier_id, a.acc_name AS supplier_name
         FROM inventorymgmt.item_reorder_level r
         JOIN inventorymgmt.item_master im ON im.business_id = r.business_id AND im.id = r.item_master_id AND im.is_active
         JOIN mastercreations.location_master l ON l.business_id = r.business_id AND l.id = r.location_master_id AND l.is_active
         LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
         LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
         LEFT JOIN last_buy lb ON lb.item_master_id = r.item_master_id
         LEFT JOIN accounts.accounts_master a ON a.business_id = r.business_id AND a.id = COALESCE(r.preferred_supplier_id, lb.account_master_id)
        WHERE r.business_id = $1 AND ($2::uuid IS NULL OR r.location_master_id = $2)`,
      [businessId, locationId],
    );

    return rows
      .filter((r) => D(r.on_hand).lt(D(r.min_qty)))
      .map((r) => {
        const shortage = D(r.min_qty).minus(D(r.on_hand));

        return {
          item_master_id: r.item_master_id,
          item_name: r.item_name,
          item_master_code: r.item_master_code,
          sku: r.item_master_product_code,
          hsn: r.item_hsn,
          unit: r.item_unit_name,
          location_master_id: r.location_master_id,
          location_name: r.location_name,
          on_hand: qty(r.on_hand),
          min_qty: qty(r.min_qty),
          shortage: qty(shortage),
          cover_pct: pct(Decimal.max(D(r.on_hand), 0), r.min_qty),
          lead_time_days: r.lead_time_days === null ? null : Number(r.lead_time_days),
          supplier_id: r.supplier_id,
          supplier_name: r.supplier_name,
          severity: D(r.on_hand).lte(D(r.min_qty).times(CRITICAL_SHARE)) ? ('critical' as const) : ('warning' as const),
        };
      })
      .sort((a, b) => (a.severity === b.severity ? Number(a.cover_pct ?? 0) - Number(b.cover_pct ?? 0) : a.severity === 'critical' ? -1 : 1));
  }

  /** "Stock Buffer Warnings": items below their minimum (item_reorder_level) at a location, critical first. */
  async stockAlerts(auth: BusinessAuthUser, q: DashboardListQueryDto) {
    await this.location(auth.businessId, q.location_master_id);
    const all = await this.stockAlertRows(auth.businessId, q.location_master_id ?? null);

    return { total: all.length, critical: all.filter((a) => a.severity === 'critical').length, items: all.slice(0, q.limit) };
  }

  private expiringLots(businessId: string, locationId: string | null, date: string, fromDays: number, toDays: number, limit: number | null) {
    return this.select<Record<string, string | null>>(
      `SELECT sr.location_master_id, l.location_name, sr.item_master_id, im.item_name, h.item_hsn, u.item_unit_name,
              cb.id AS item_child_barcode_id, cb.item_child_barcode, cb.batch_no, cb.expiry_date, (cb.expiry_date - $3::date) AS days_left,
              sr.item_qty, sr.item_mrp, sr.item_pur_rate, sr.item_qty * sr.item_pur_rate AS cost_value, sr.item_qty * sr.item_mrp AS mrp_value,
              cb.accounts_master_id AS supplier_id, a.acc_name AS supplier_name
         FROM inventorymgmt.stock_register sr
         JOIN inventorymgmt.item_child_barcode cb ON cb.business_id = sr.business_id AND cb.id = sr.item_child_barcode_id
         JOIN inventorymgmt.item_master im ON im.business_id = sr.business_id AND im.id = sr.item_master_id
         JOIN mastercreations.location_master l ON l.business_id = sr.business_id AND l.id = sr.location_master_id
         LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
         LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
         LEFT JOIN accounts.accounts_master a ON a.business_id = cb.business_id AND a.id = cb.accounts_master_id
        WHERE sr.business_id = $1 AND ($2::uuid IS NULL OR sr.location_master_id = $2) AND sr.item_qty > 0
          AND cb.expiry_date BETWEEN $3::date + $4::int AND $3::date + $5::int
        ORDER BY cb.expiry_date, im.item_name
        ${limit ? `LIMIT ${Number(limit)}` : ''}`,
      [businessId, locationId, date, fromDays, toDays],
    );
  }

  private async expiringSummary(businessId: string, locationId: string | null, date: string, fromDays: number, toDays: number) {
    const [s] = await this.select<{ lots: number; cost_value: string; mrp_value: string }>(
      `SELECT count(*)::int AS lots, COALESCE(sum(sr.item_qty * sr.item_pur_rate), 0) AS cost_value, COALESCE(sum(sr.item_qty * sr.item_mrp), 0) AS mrp_value
         FROM inventorymgmt.stock_register sr
         JOIN inventorymgmt.item_child_barcode cb ON cb.business_id = sr.business_id AND cb.id = sr.item_child_barcode_id
        WHERE sr.business_id = $1 AND ($2::uuid IS NULL OR sr.location_master_id = $2) AND sr.item_qty > 0
          AND cb.expiry_date BETWEEN $3::date + $4::int AND $3::date + $5::int`,
      [businessId, locationId, date, fromDays, toDays],
    );

    return { from_days: fromDays, to_days: toDays, lots: s.lots, at_risk_cost: money(s.cost_value), at_risk_mrp: money(s.mrp_value) };
  }

  /** "Expiring Batches": in-stock lots expiring within the window, soonest first, with value at risk and the supplier (for RTV). */
  async expiringBatches(auth: BusinessAuthUser, q: DashboardExpiryQueryDto) {
    if (q.from_days > q.to_days) throw new BadRequestException({ message: 'from_days must not exceed to_days', details: { code: 'INVALID_RANGE' } });

    await this.location(auth.businessId, q.location_master_id);
    const date = q.date ?? todayIst();
    const loc = q.location_master_id ?? null;
    const [summary, lots] = await Promise.all([this.expiringSummary(auth.businessId, loc, date, q.from_days, q.to_days), this.expiringLots(auth.businessId, loc, date, q.from_days, q.to_days, q.limit)]);

    return {
      as_of: date,
      ...summary,
      batches: lots.map((r) => ({
        ...r,
        days_left: Number(r.days_left),
        item_qty: qty(r.item_qty),
        cost_value: money(r.cost_value),
        mrp_value: money(r.mrp_value),
        supplier_return_possible: !!r.supplier_id,
      })),
    };
  }

  /** "Live Sales Ledger & GST E-Invoice Feed": the day's bills, newest first, with party / GSTIN, HSNs, tax split, payment, IRN and e-way state. */
  async salesFeed(auth: BusinessAuthUser, q: DashboardSalesFeedQueryDto) {
    await this.location(auth.businessId, q.location_master_id);
    const date = q.date ?? todayIst();
    const w = new SqlWhere('s.business_id = $1 AND s.business_date = $2::date AND s.status IN (\'posted\', \'cancelled\')', auth.businessId, date)
      .add('s.location_master_id = ?', q.location_master_id)
      .add(
        `EXISTS (SELECT 1 FROM salesmgmt.sales_register_details fd JOIN inventorymgmt.item_master fi ON fi.business_id = fd.business_id AND fi.id = fd.item_master_id
                   JOIN inventorymgmt.item_hsn fh ON fh.business_id = fi.business_id AND fh.id = fi.item_hsn_id
                  WHERE fd.business_id = s.business_id AND fd.sales_register_id = s.id AND fh.item_hsn LIKE ? || '%')`,
        q.hsn,
      );

    const page = await sqlPage<Row>(
      this.sequelize,
      `SELECT s.id, s.bill_num, s.sale_date_time, s.status, t.sales_type_name, s.location_master_id, l.location_name, cm.counter_name,
              s.customer_master_id, COALESCE(s.customer_name, c.customer_name) AS customer_name, s.customer_gstin, (s.customer_gstin IS NOT NULL) AS is_b2b,
              s.is_inter_state, s.place_of_supply, st.state_name AS place_of_supply_name,
              (SELECT array_agg(DISTINCT h.item_hsn ORDER BY h.item_hsn) FROM salesmgmt.sales_register_details d
                 JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
                 JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
                WHERE d.business_id = s.business_id AND d.sales_register_id = s.id) AS hsn_codes,
              s.taxable_amount, s.cgst_amount, s.sgst_amount, s.igst_amount, s.cess_amount, s.total_amount, s.paid_amount, s.balance_due, s.payment_status,
              (SELECT array_agg(DISTINCT p.mop_name) FROM salesmgmt.sales_register_mop m
                 JOIN accounts.mode_of_payment p ON p.business_id = m.business_id AND p.id = m.mode_of_payment_id
                WHERE m.business_id = s.business_id AND m.sales_register_id = s.id AND NOT m.is_collection) AS payment_modes,
              c.customer_credit_days, s.einvoice_status, s.irn, s.irn_ack_no, s.irn_ack_date, s.eway_bill_no, s.eway_bill_date,
              (s.total_amount >= ${EWAY_THRESHOLD}) AS eway_required
         FROM salesmgmt.sales_register s
         JOIN mastercreations.location_master l ON l.business_id = s.business_id AND l.id = s.location_master_id
         LEFT JOIN salesmgmt.sales_type t ON t.business_id = s.business_id AND t.id = s.sales_type_id
         LEFT JOIN salesmgmt.counter_master cm ON cm.business_id = s.business_id AND cm.id = s.counter_master_id
         LEFT JOIN customermgmt.customer_master c ON c.business_id = s.business_id AND c.id = s.customer_master_id
         LEFT JOIN main.central_data_state st ON st.state_code = s.place_of_supply
        WHERE ${w.sql}`,
      w.bind,
      's.sale_date_time DESC, s.sales_register_code DESC',
      q.page,
      q.pageSize,
    );

    return page;
  }
}
