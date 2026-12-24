import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, StreamableFile } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ActorPermissionService } from '../../../common/auth/actor-permission.service';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { D, money } from '../../../common/utils/money.util';
import { csvFile } from '../../../common/utils/register.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { SubmitShiftCloseDto } from '../cashier-shift/cashier-shift.dto';
import { CashierShiftService } from '../cashier-shift/cashier-shift.service';
import { CloseDayDto, DayEndQueryDto, DayEndReportQueryDto, ReopenDayDto } from './day-end-closing.dto';
import { DayEndClosingModel } from './day-end-closing.model';

type Row = Record<string, unknown>;

/** matched | short | excess, or not_declared while nothing was counted / declared. */
const tenderStatus = (difference: string | null) => (difference === null ? 'not_declared' : D(difference).isZero() ? 'matched' : D(difference).isNegative() ? 'short' : 'excess');
const STATUS_LABEL: Record<string, string> = { matched: 'Matched', short: 'Short', excess: 'Excess', not_declared: 'Not declared' };

/** Day-end closing (SRD 3.18), the day-end report (SRD 3.19), Submit & Close Day and the till Z-report. */
@Injectable()
export class DayEndClosingService {
  private readonly logger = new Logger(DayEndClosingService.name);

  constructor(
    @InjectModel(DayEndClosingModel) private readonly closings: typeof DayEndClosingModel,
    private readonly context: PostingContextService,
    private readonly sequelize: Sequelize,
    private readonly shifts: CashierShiftService,
    private readonly permissions: ActorPermissionService,
  ) {}

  list(businessId: string, q: DayEndQueryDto) {
    const w = new SqlWhere('d.business_id = $1', businessId)
      .add('d.location_master_id = ?', q.location_master_id)
      .add('d.business_date >= ?::date', q.from)
      .add('d.business_date <= ?::date', q.to)
      .add('d.status = ?', q.status);

    return sqlPage(this.sequelize, `SELECT d.* FROM salesmgmt.day_end_closing d WHERE ${w.sql}`, w.bind, 'd.business_date DESC', q.page, q.pageSize);
  }

  async get(businessId: string, id: string, transaction?: Transaction) {
    const row = await this.closings.findOne({ where: { business_id: businessId, id }, transaction, lock: transaction?.LOCK.UPDATE });

    if (!row) throw new NotFoundException({ message: 'Day-end closing not found', details: { code: 'DAY_END_NOT_FOUND' } });

    return row;
  }

  /** Locks the date: needs every shift of the day closed; snapshots the totals. */
  close(auth: BusinessAuthUser, dto: CloseDayDto) {
    return this.sequelize.transaction((transaction) => this.closeInTransaction(auth, dto, transaction));
  }

  /**
   * Cash is compared on a drawer basis: expected = Σ closed shifts' expected cash (float + cash taken − paid out),
   * counted = cash_counted if given, else Σ shifts' counted cash. A location without shifts falls back to the net
   * cash tenders of the day. (Before, a drawer count incl. floats was compared with tenders excl. floats.)
   */
  async closeInTransaction(auth: BusinessAuthUser, dto: CloseDayDto, transaction: Transaction) {
    await this.context.location(auth.businessId, dto.location_master_id, transaction);

    const [open] = await this.sequelize.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM salesmgmt.cashier_shift WHERE business_id = $1 AND location_master_id = $2 AND status = 'open' AND business_date <= $3::date`,
      { bind: [auth.businessId, dto.location_master_id, dto.business_date], type: QueryTypes.SELECT, transaction },
    );

    if (open.n) throw new ConflictException({ message: `Close the ${open.n} open shift(s) first`, details: { code: 'OPEN_SHIFTS', open_shifts: open.n } });

    const r = await this.report(auth.businessId, { location_master_id: dto.location_master_id, business_date: dto.business_date }, transaction);
    const [drawer] = await this.sequelize.query<{ shifts: number; expected: string; counted: string }>(
      `SELECT count(*)::int AS shifts, COALESCE(sum(expected_cash), 0) AS expected, COALESCE(sum(counted_cash), 0) AS counted FROM salesmgmt.cashier_shift
        WHERE business_id = $1 AND location_master_id = $2 AND business_date = $3::date AND status = 'closed'`,
      { bind: [auth.businessId, dto.location_master_id, dto.business_date], type: QueryTypes.SELECT, transaction },
    );
    const cashExpected = drawer.shifts ? D(drawer.expected) : D(r.tenders.filter((t) => t.mop_type === 'cash').reduce((a, t) => a.plus(t.net), D(0)));
    const counted = dto.cash_counted ?? (drawer.shifts ? drawer.counted : undefined);
    const values = {
      bills_count: r.summary.bills_count,
      returns_count: r.summary.returns_count,
      voids_count: r.summary.voids_count,
      gross_sales: r.summary.gross_sales,
      returns_total: r.summary.returns_total,
      net_sales: r.summary.net_sales,
      taxable_amount: r.summary.taxable_amount,
      tax_amount: r.summary.tax_amount,
      cash_expected: money(cashExpected),
      cash_counted: counted !== undefined ? money(counted) : null,
      cash_difference: counted !== undefined ? money(D(counted).minus(cashExpected)) : null,
      tender_summary: { tenders: r.tenders, cash_basis: drawer.shifts ? 'drawer' : 'tenders', shifts: drawer.shifts },
      remarks: dto.remarks ?? null,
      status: 'closed',
      closed_at: new Date(),
      closed_by: auth.actorId,
      updated_by: auth.actorId,
    };
    const existing = await this.closings.findOne({
      where: { business_id: auth.businessId, location_master_id: dto.location_master_id, business_date: dto.business_date },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (existing?.status === 'closed') throw new ConflictException({ message: 'This day is already closed', details: { code: 'DAY_CLOSED' } });
    if (existing) return existing.update(values, { transaction });

    return this.closings.create(
      {
        business_id: auth.businessId,
        day_end_closing_code: await nextBusinessCode(this.sequelize, transaction, 'salesmgmt.day_end_closing', 'day_end_closing_code', auth.businessId),
        location_master_id: dto.location_master_id,
        business_date: dto.business_date,
        ...values,
        created_by: auth.actorId,
      },
      { transaction },
    );
  }

  /**
   * "Submit Cash & Close Day (F10)", atomically: closes the shift (denominations, tenders, safe drop) and, when no other
   * shift at the location is still open for the day, closes the business day with the closing remarks. With other
   * shifts open the shift still closes and day_close reports them.
   */
  async submitShift(auth: BusinessAuthUser, shiftId: string, dto: SubmitShiftCloseDto) {
    const closeDay = dto.close_day ?? true;

    if (closeDay && !(await this.permissions.has(auth, 'salesmgmt.day_end.manage'))) {
      throw new ForbiddenException({ message: 'Closing the day needs the day-end permission; close the shift only (close_day: false)', details: { code: 'PERMISSION_REQUIRED', permission: 'salesmgmt.day_end.manage' } });
    }

    const dayClose = await this.sequelize.transaction(async (t) => {
      const shift = await this.shifts.closeInTransaction(auth, shiftId, dto, t);

      if (!closeDay) return { requested: false, closed: false };

      const others = await this.sequelize.query<{ id: string; counter_name: string }>(
        `SELECT s.id, c.counter_name FROM salesmgmt.cashier_shift s JOIN salesmgmt.counter_master c ON c.business_id = s.business_id AND c.id = s.counter_master_id
          WHERE s.business_id = $1 AND s.location_master_id = $2 AND s.status = 'open' AND s.business_date <= $3::date`,
        { bind: [auth.businessId, shift.location_master_id, shift.business_date], type: QueryTypes.SELECT, transaction: t },
      );

      if (others.length) return { requested: true, closed: false, code: 'OPEN_SHIFTS', open_shifts: others };

      const day = await this.closeInTransaction(auth, { location_master_id: shift.location_master_id, business_date: shift.business_date, remarks: dto.closing_notes }, t);

      return { requested: true, closed: true, day_end_closing_id: day.id, cash_expected: day.cash_expected, cash_counted: day.cash_counted, cash_difference: day.cash_difference };
    });

    // "Z-Report Archived": the Z-report as it stands at close (a failure here does not undo the close; it is archived on first view).
    await this.zReport(auth.businessId, shiftId).catch((e: Error) => this.logger.warn(`Z-report of shift ${shiftId} not archived at close: ${e.message}`));

    return { closing: await this.shifts.closing(auth.businessId, shiftId), day_close: dayClose };
  }

  /**
   * Day End Report (Z-Report) of one till. Open shift: live X-report. Closed shift: the archived Z-report (archived on
   * first generation after close); live = true recomputes it and reports whether it still matches the archive.
   */
  async zReport(businessId: string, shiftId: string, opts: { live?: boolean } = {}): Promise<Row> {
    const [stored] = await this.sequelize.query<{ status: string; z_report_snapshot: Row | null; z_report_archived_at: Date | null }>(
      'SELECT status, z_report_snapshot, z_report_archived_at FROM salesmgmt.cashier_shift WHERE business_id = $1 AND id = $2',
      { bind: [businessId, shiftId], type: QueryTypes.SELECT },
    );

    if (!stored) throw new NotFoundException({ message: 'Shift not found', details: { code: 'SHIFT_NOT_FOUND' } });
    if (stored.status === 'closed' && stored.z_report_snapshot && !opts.live) {
      return { ...stored.z_report_snapshot, archived: true, archived_at: stored.z_report_archived_at };
    }

    const report = await this.buildZReport(businessId, shiftId);

    if (stored.status !== 'closed') return { ...report, archived: false, archived_at: null };

    if (!stored.z_report_snapshot) {
      // First Z-report after close: archive it (a concurrent first view keeps whichever was written first).
      const [row] = await this.sequelize.query<{ z_report_snapshot: Row; z_report_archived_at: Date }>(
        `UPDATE salesmgmt.cashier_shift SET z_report_snapshot = COALESCE(z_report_snapshot, $3::jsonb), z_report_archived_at = COALESCE(z_report_archived_at, now())
          WHERE business_id = $1 AND id = $2 RETURNING z_report_snapshot, z_report_archived_at`,
        { bind: [businessId, shiftId, JSON.stringify(report)], type: QueryTypes.SELECT },
      );

      return { ...row.z_report_snapshot, archived: true, archived_at: row.z_report_archived_at };
    }

    // live on an archived Z-report: say whether anything moved since it was archived.
    const key = (r: Row) => JSON.stringify([r.kpis, r.tender_reconciliation, r.gst_summary]);

    return { ...report, archived: false, archived_at: stored.z_report_archived_at, differs_from_archive: key(report) !== key(stored.z_report_snapshot) };
  }

  /** "Export Excel": the Z-report as CSV sections (summary, tender reconciliation, GST by rate, audit). */
  async zReportCsv(businessId: string, shiftId: string, opts: { live?: boolean } = {}): Promise<StreamableFile> {
    const z = (await this.zReport(businessId, shiftId, opts)) as Row & {
      kpis: Row;
      tender_reconciliation: { rows: Row[]; totals: Row };
      gst_summary: Row;
      tax_by_rate: Row[];
      audit: Row;
      shift: Row & { counter: Row; cashier: Row };
    };
    const k = z.kpis;
    const blank: unknown[] = [];
    const rows: unknown[][] = [
      ['Report', `${z.report_type}-Report #${z.z_number}`, z.archived ? `Archived ${new Date(z.archived_at as string).toISOString()}` : 'Live'],
      ['Business date', z.shift.business_date],
      ['Shift', `${z.shift.shift_label ?? ''} (${z.shift.counter?.counter_name ?? ''})`],
      ['Cashier', z.shift.cashier?.name ?? ''],
      blank,
      ['Net day sales', k.net_day_sales],
      ['Invoices', k.invoices_count],
      ['Returns', k.returns_count, k.returns_total],
      ['Total expected tenders', k.total_expected_tenders],
      ['Opening float', k.opening_float],
      ['Total declared / counted', k.total_declared ?? ''],
      ['Net tender difference', k.net_difference ?? '', k.difference_label],
      blank,
      ['Tender / payment mode', 'Txns', 'System expected', 'Actual declared', 'Difference', 'Status'],
      ...z.tender_reconciliation.rows.map((r) => [r.label, r.txns, r.expected_amount, r.declared_amount ?? '', r.difference_amount ?? '', r.status_label]),
      ['Total', z.tender_reconciliation.totals.txns, z.tender_reconciliation.totals.expected_amount, z.tender_reconciliation.totals.declared_amount ?? '', z.tender_reconciliation.totals.difference_amount ?? ''],
      blank,
      ['GST rate %', 'Taxable', 'CGST', 'SGST', 'IGST', 'Cess'],
      ...z.tax_by_rate.map((t) => [t.gst_rate, t.taxable_value, t.cgst, t.sgst, t.igst, t.cess]),
      ['Net of returns', z.gst_summary.taxable_amount, z.gst_summary.cgst_amount, z.gst_summary.sgst_amount, z.gst_summary.igst_amount, z.gst_summary.cess_amount],
      blank,
      ['Closed at', z.audit.closed_at ?? ''],
      ['Closed by', z.audit.closed_by_name ?? ''],
      ['Next day opening float', z.audit.next_day_opening_float ?? ''],
      ['Notes', z.audit.note ?? ''],
    ];

    return csvFile(['Day End Report (Z-Report)', '', '', '', '', ''], rows, `z-report-${z.shift.business_date}-${String(z.z_number)}.csv`);
  }

  /**
   * "Preview Z-Report" for one till: X-report while the shift is open, Z-report once closed. Bills, voids and returns
   * of the shift, discounts, GST by rate, tenders that passed through the till, Khata credit and the drawer card.
   */
  private async buildZReport(businessId: string, shiftId: string): Promise<Row> {
    const closing = await this.shifts.closing(businessId, shiftId);
    const bind = [businessId, shiftId];
    const q = <T extends object>(sql: string) => this.sequelize.query<T>(sql, { bind, type: QueryTypes.SELECT });
    const [txnRows, [gst], [closer]] = await Promise.all([
      // TXNS per payment mode: bills paid with it, advances taken and refunds paid out with it through this till.
      q<{ mode_of_payment_id: string; txns: number }>(
        `SELECT mode_of_payment_id, sum(n)::int AS txns FROM (
           SELECT m.mode_of_payment_id, count(DISTINCT m.sales_register_id) AS n
             FROM salesmgmt.sales_register_mop m JOIN salesmgmt.sales_register s ON s.business_id = m.business_id AND s.id = m.sales_register_id
            WHERE m.business_id = $1 AND m.cashier_shift_id = $2 AND s.status = 'posted' GROUP BY 1
           UNION ALL
           SELECT a.mode_of_payment_id, count(*) FROM salesmgmt.sales_order_advance a WHERE a.business_id = $1 AND a.cashier_shift_id = $2 GROUP BY 1
           UNION ALL
           SELECT a.mode_of_payment_id, count(*) FROM salesmgmt.sales_order_advance a WHERE a.business_id = $1 AND a.refund_shift_id = $2 AND a.refunded_amount > 0 GROUP BY 1
           UNION ALL
           SELECT r.mode_of_payment_id, count(DISTINCT r.sales_return_register_id)
             FROM salesmgmt.sales_return_register_mop r JOIN salesmgmt.sales_return_register h ON h.business_id = r.business_id AND h.id = r.sales_return_register_id
            WHERE r.business_id = $1 AND r.cashier_shift_id = $2 AND h.status = 'posted' GROUP BY 1) x
          GROUP BY 1`,
      ),
      q<Row>(
        `SELECT b.taxable - r.taxable AS taxable, b.cgst - r.cgst AS cgst, b.sgst - r.sgst AS sgst, b.igst - r.igst AS igst, b.cess - r.cess AS cess
           FROM (SELECT COALESCE(sum(taxable_amount), 0) AS taxable, COALESCE(sum(cgst_amount), 0) AS cgst, COALESCE(sum(sgst_amount), 0) AS sgst,
                        COALESCE(sum(igst_amount), 0) AS igst, COALESCE(sum(cess_amount), 0) AS cess
                   FROM salesmgmt.sales_register WHERE business_id = $1 AND cashier_shift_id = $2 AND status = 'posted') b,
                (SELECT COALESCE(sum(taxable_amount), 0) AS taxable, COALESCE(sum(cgst_amount), 0) AS cgst, COALESCE(sum(sgst_amount), 0) AS sgst,
                        COALESCE(sum(igst_amount), 0) AS igst, COALESCE(sum(cess_amount), 0) AS cess
                   FROM salesmgmt.sales_return_register WHERE business_id = $1 AND cashier_shift_id = $2 AND status = 'posted') r`,
      ),
      q<{ closed_by_name: string | null }>(
        `SELECT (SELECT trim(n.first_name || ' ' || coalesce(n.last_name, '')) FROM (
                   SELECT first_name, last_name FROM mastercreations.owner_master WHERE id = s.closed_by
                   UNION ALL
                   SELECT first_name, last_name FROM mastercreations.employee_master WHERE business_id = s.business_id AND id = s.closed_by) n LIMIT 1) AS closed_by_name
           FROM salesmgmt.cashier_shift s WHERE s.business_id = $1 AND s.id = $2`,
      ),
    ]);
    const [[sales], [returns], taxByRate, tenders, [seller]] = await Promise.all([
      q<Row>(
        `SELECT count(*) FILTER (WHERE status = 'posted')::int AS bills_count, count(*) FILTER (WHERE status = 'cancelled')::int AS voids_count,
                COALESCE(sum(total_amount) FILTER (WHERE status = 'cancelled'), 0) AS voids_total,
                min(bill_num) FILTER (WHERE status = 'posted') AS first_bill_num, max(bill_num) FILTER (WHERE status = 'posted') AS last_bill_num,
                COALESCE(sum(bill_total) FILTER (WHERE status = 'posted'), 0) AS gross_before_discount,
                COALESCE(sum(discount_total + other_discounts) FILTER (WHERE status = 'posted'), 0) AS discounts,
                COALESCE(sum(total_amount) FILTER (WHERE status = 'posted'), 0) AS gross_sales,
                COALESCE(sum(taxable_amount) FILTER (WHERE status = 'posted'), 0) AS taxable,
                COALESCE(sum(cgst_amount + sgst_amount + igst_amount + cess_amount) FILTER (WHERE status = 'posted'), 0) AS tax,
                COALESCE(sum(round_off) FILTER (WHERE status = 'posted'), 0) AS round_off
           FROM salesmgmt.sales_register WHERE business_id = $1 AND cashier_shift_id = $2`,
      ),
      q<Row>(
        `SELECT count(*)::int AS returns_count, COALESCE(sum(total_amount), 0) AS returns_total, COALESCE(sum(taxable_amount), 0) AS taxable,
                COALESCE(sum(cgst_amount + sgst_amount + igst_amount + cess_amount), 0) AS tax
           FROM salesmgmt.sales_return_register WHERE business_id = $1 AND cashier_shift_id = $2 AND status = 'posted'`,
      ),
      q(
        `SELECT d.item_gst_rate AS gst_rate, sum(d.taxable_value) AS taxable_value, sum(d.cgst_amount) AS cgst, sum(d.sgst_amount) AS sgst, sum(d.igst_amount) AS igst, sum(d.cess_amount) AS cess
           FROM salesmgmt.sales_register_details d JOIN salesmgmt.sales_register s ON s.business_id = d.business_id AND s.id = d.sales_register_id
          WHERE s.business_id = $1 AND s.cashier_shift_id = $2 AND s.status = 'posted' GROUP BY d.item_gst_rate ORDER BY d.item_gst_rate`,
      ),
      this.shifts.expected(businessId, (await this.shifts.model(businessId, shiftId))),
      q<Row>(
        `SELECT b.business_name, l.location_name, l.address, l.city, l.pin, l.state_code, g.gstin
           FROM salesmgmt.cashier_shift s
           JOIN mastercreations.business_master b ON b.id = s.business_id
           JOIN mastercreations.location_master l ON l.business_id = s.business_id AND l.id = s.location_master_id
           LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
          WHERE s.business_id = $1 AND s.id = $2`,
      ),
    ]);

    const closed = closing.shift.status === 'closed';
    const txnsOf = new Map(txnRows.map((t) => [t.mode_of_payment_id, t.txns]));
    const cashTender = tenders.find((t) => t.mop_type === 'cash');
    const float = D(closing.drawer.opening_float);
    // Cash in Drawer (Net of Float): what the till took in cash vs what was counted, both less the opening float.
    const cashExpected = D(closing.drawer.expected_cash).minus(float);
    const cashDeclared = closing.drawer.counted_cash === null ? null : D(closing.drawer.counted_cash).minus(float);
    const recon: Row[] = [
      {
        key: 'cash',
        label: 'Cash in Drawer (Net of Float)',
        mode_of_payment_id: cashTender?.mode_of_payment_id ?? null,
        mop_type: 'cash',
        txns: cashTender ? (txnsOf.get(cashTender.mode_of_payment_id) ?? 0) : 0,
        expected_amount: money(cashExpected),
        declared_amount: cashDeclared === null ? null : money(cashDeclared),
        difference_amount: cashDeclared === null ? null : money(cashDeclared.minus(cashExpected)),
      },
      ...closing.non_cash.map((t) => ({
        key: t.mode_of_payment_id,
        label: t.mop_name,
        mode_of_payment_id: t.mode_of_payment_id,
        mop_type: t.mop_type,
        txns: txnsOf.get(t.mode_of_payment_id) ?? 0,
        expected_amount: t.expected_amount,
        declared_amount: t.declared_amount,
        difference_amount: t.difference_amount ?? (t.declared_amount === null ? null : money(D(t.declared_amount).minus(t.expected_amount))),
      })),
      // Khata / customer credit: no money to count; the system figure is the declaration.
      {
        key: 'khata',
        label: 'Khata / Customer Credit',
        mode_of_payment_id: null,
        mop_type: 'credit',
        system_only: true,
        txns: closing.khata_credit.bills,
        expected_amount: closing.khata_credit.amount,
        declared_amount: closing.khata_credit.amount,
        difference_amount: '0.00',
      },
    ]
      // Payment modes the till never used and nobody declared are left out.
      .filter((r) => r.key === 'cash' || r.key === 'khata' || (r.txns as number) > 0 || !D(r.expected_amount as string).isZero() || r.declared_amount !== null)
      .map((r) => {
        const status = tenderStatus(r.difference_amount as string | null);

        return { ...r, status, status_label: STATUS_LABEL[status] };
      });
    const sumOf = (k: string) => recon.reduce((acc, r) => acc.plus((r[k] as string | null) ?? 0), D(0));
    const allDeclared = recon.every((r) => r.declared_amount !== null);
    const expectedNet = sumOf('expected_amount');
    const declaredNet = allDeclared ? sumOf('declared_amount') : null;
    const difference = declaredNet === null ? null : declaredNet.minus(expectedNet);
    const cashDiff = D((recon[0].difference_amount as string | null) ?? 0);
    const netSales = D(sales.gross_sales as string).minus(returns.returns_total as string);

    return {
      report_type: closing.shift.status === 'closed' ? 'Z' : 'X',
      /** Tiles: NET DAY SALES · TOTAL EXPECTED TENDERS (incl. opening float) · TOTAL DECLARED / COUNTED · NET TENDER DIFFERENCE. */
      kpis: {
        net_day_sales: money(netSales),
        invoices_count: sales.bills_count,
        returns_count: returns.returns_count,
        returns_total: money(returns.returns_total as string),
        opening_float: money(float),
        total_expected_tenders: money(expectedNet.plus(float)),
        total_expected_net_of_float: money(expectedNet),
        total_declared: declaredNet === null ? null : money(declaredNet.plus(float)),
        net_difference: difference === null ? null : money(difference),
        difference_status: tenderStatus(difference === null ? null : money(difference)),
        /** "Shortage in Cash Drawer" / "Excess in Cash Drawer" when the cash line is off, else by the overall difference. */
        difference_label:
          difference === null ? 'Not yet counted'
          : !cashDiff.isZero() ? (cashDiff.isNegative() ? 'Shortage in Cash Drawer' : 'Excess in Cash Drawer')
          : difference.isZero() ? 'All tenders matched'
          : difference.isNegative() ? 'Shortage in tenders' : 'Excess in tenders',
        verified_by: closed ? (closing.shift.cashier.name ?? closer?.closed_by_name ?? null) : null,
      },
      /** Tender-Wise Difference & Reconciliation (cash net of float; Khata at its system figure). */
      tender_reconciliation: {
        rows: recon,
        totals: {
          txns: recon.reduce((acc, r) => acc + (r.txns as number), 0),
          expected_amount: money(expectedNet),
          declared_amount: declaredNet === null ? null : money(declaredNet),
          difference_amount: difference === null ? null : money(difference),
        },
      },
      /** GST & Tax Summary (Day): net of returns of the shift. */
      gst_summary: {
        taxable_amount: money(gst.taxable as string),
        cgst_amount: money(gst.cgst as string),
        sgst_amount: money(gst.sgst as string),
        cgst_sgst_amount: money(D(gst.cgst as string).plus(gst.sgst as string)),
        igst_amount: money(gst.igst as string),
        cess_amount: money(gst.cess as string),
        total_tax: money(D(gst.cgst as string).plus(gst.sgst as string).plus(gst.igst as string).plus(gst.cess as string)),
      },
      /** Shift & Audit Notes. */
      audit: {
        closed_at: closing.shift.closed_at ?? null,
        closed_by_name: closer?.closed_by_name ?? null,
        cash_variance: closed ? money(cashDiff) : null,
        cash_variance_status: closed ? tenderStatus(money(cashDiff)) : null,
        /** No GL vouchers in the system yet: the variance is recorded on the shift, not posted to a Short / Excess ledger. */
        variance_posting: closed && !cashDiff.isZero() ? { posted: false, reason: 'GL_NOT_AVAILABLE', ledger: null } : null,
        next_day_opening_float: closing.handover.retained_float,
        safe_drop_amount: closing.handover.safe_drop_amount,
        closing_notes: closing.handover.closing_notes,
        day_status: closing.day.status,
        note: closed
          ? [
              `Closed${closing.shift.closed_at ? ` at ${new Date(closing.shift.closed_at as string).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })}` : ''}${closer?.closed_by_name ? ` by ${closer.closed_by_name}` : ''}.`,
              cashDiff.isZero() ? 'Cash matched.' : `${money(cashDiff.abs())} cash ${cashDiff.isNegative() ? 'shortage' : 'excess'} recorded on the shift.`,
              closing.handover.retained_float ? `Next day opening float: ${closing.handover.retained_float}.` : null,
            ].filter(Boolean).join(' ')
          : null,
      },
      preview: closing.shift.status !== 'closed',
      z_number: closing.shift.cashier_shift_code,
      seller,
      shift: closing.shift,
      sales: {
        bills_count: sales.bills_count,
        first_bill_num: sales.first_bill_num,
        last_bill_num: sales.last_bill_num,
        gross_before_discount: money(sales.gross_before_discount as string),
        discounts: money(sales.discounts as string),
        gross_sales: money(sales.gross_sales as string),
        round_off: money(sales.round_off as string),
        voids_count: sales.voids_count,
        voids_total: money(sales.voids_total as string),
        returns_count: returns.returns_count,
        returns_total: money(returns.returns_total as string),
        net_sales: money(D(sales.gross_sales as string).minus(returns.returns_total as string)),
        taxable_amount: money(D(sales.taxable as string).minus(returns.taxable as string)),
        tax_amount: money(D(sales.tax as string).minus(returns.tax as string)),
      },
      tax_by_rate: taxByRate,
      tenders,
      khata_credit: closing.khata_credit,
      drawer: closing.drawer,
      denominations: closing.denominations,
      handover: closing.handover,
      generated_at: new Date().toISOString(),
    };
  }

  reopen(auth: BusinessAuthUser, id: string, dto: ReopenDayDto) {
    return this.sequelize.transaction(async (transaction) => {
      const row = await this.get(auth.businessId, id, transaction);

      if (row.status !== 'closed') throw new ConflictException({ message: 'Day is not closed', details: { code: 'INVALID_DOCUMENT_STATUS' } });

      return row.update(
        { status: 'reopened', reopened_at: new Date(), reopened_by: auth.actorId, remarks: `${row.remarks ?? ''}\nReopened: ${dto.reason}`.trim(), updated_by: auth.actorId },
        { transaction },
      );
    });
  }

  /** Day-end report: sales, returns, voids, tenders, tax by rate, sales types, top items and shifts for a date. */
  async report(businessId: string, q: DayEndReportQueryDto, transaction?: Transaction) {
    const bind = [businessId, q.location_master_id, q.business_date];
    const one = async <T extends object>(sql: string): Promise<T> => (await this.sequelize.query<T>(sql, { bind, type: QueryTypes.SELECT, transaction }))[0];
    const many = <T extends object>(sql: string) => this.sequelize.query<T>(sql, { bind, type: QueryTypes.SELECT, transaction });
    const billWhere = 's.business_id = $1 AND s.location_master_id = $2 AND s.business_date = $3::date';
    const retWhere = 'r.business_id = $1 AND r.location_master_id = $2 AND r.business_date = $3::date';

    const sales = await one<{ bills_count: number; voids_count: number; gross_sales: string; taxable: string; tax: string; discounts: string; credit_sales: string }>(
      `SELECT count(*) FILTER (WHERE s.status = 'posted')::int AS bills_count, count(*) FILTER (WHERE s.status = 'cancelled')::int AS voids_count,
              COALESCE(sum(s.total_amount) FILTER (WHERE s.status = 'posted'), 0) AS gross_sales,
              COALESCE(sum(s.taxable_amount) FILTER (WHERE s.status = 'posted'), 0) AS taxable,
              COALESCE(sum(s.cgst_amount + s.sgst_amount + s.igst_amount + s.cess_amount) FILTER (WHERE s.status = 'posted'), 0) AS tax,
              COALESCE(sum(s.discount_total + s.other_discounts) FILTER (WHERE s.status = 'posted'), 0) AS discounts,
              COALESCE(sum(s.balance_due) FILTER (WHERE s.status = 'posted'), 0) AS credit_sales
         FROM salesmgmt.sales_register s WHERE ${billWhere}`,
    );
    const returns = await one<{ returns_count: number; returns_total: string; taxable: string; tax: string }>(
      `SELECT count(*)::int AS returns_count, COALESCE(sum(r.total_amount), 0) AS returns_total, COALESCE(sum(r.taxable_amount), 0) AS taxable,
              COALESCE(sum(r.cgst_amount + r.sgst_amount + r.igst_amount + r.cess_amount), 0) AS tax
         FROM salesmgmt.sales_return_register r WHERE ${retWhere} AND r.status = 'posted'`,
    );
    const tenders = await many<{ mode_of_payment_id: string; mop_name: string; mop_type: string; received: string; refunded: string; net: string }>(
      `SELECT p.id AS mode_of_payment_id, p.mop_name, p.mop_type,
              COALESCE((SELECT sum(m.mop_id_amount) FROM salesmgmt.sales_register_mop m JOIN salesmgmt.sales_register s ON s.business_id = m.business_id AND s.id = m.sales_register_id
                         WHERE m.business_id = p.business_id AND m.mode_of_payment_id = p.id AND ${billWhere} AND s.status = 'posted' AND m.sales_order_advance_id IS NULL), 0)
              -- order advances: counted the day they were taken, not again when a bill adjusts them
              + COALESCE((SELECT sum(a.amount) FROM salesmgmt.sales_order_advance a
                           WHERE a.business_id = p.business_id AND a.mode_of_payment_id = p.id AND a.location_master_id = $2 AND a.receipt_date = $3::date), 0) AS received,
              COALESCE((SELECT sum(x.mop_id_amount) FROM salesmgmt.sales_return_register_mop x JOIN salesmgmt.sales_return_register r ON r.business_id = x.business_id AND r.id = x.sales_return_register_id
                         WHERE x.business_id = p.business_id AND x.mode_of_payment_id = p.id AND ${retWhere} AND r.status = 'posted'), 0)
              + COALESCE((SELECT sum(a.refunded_amount) FROM salesmgmt.sales_order_advance a
                           WHERE a.business_id = p.business_id AND a.mode_of_payment_id = p.id AND a.location_master_id = $2
                             AND a.refunded_at IS NOT NULL AND (a.refunded_at AT TIME ZONE 'Asia/Kolkata')::date = $3::date), 0) AS refunded,
              0 AS net
         FROM accounts.mode_of_payment p WHERE p.business_id = $1 ORDER BY p.mop_code`,
    );

    tenders.forEach((t) => (t.net = money(D(t.received).minus(t.refunded))));

    const [taxByRate, bySalesType, topItems, shifts] = await Promise.all([
      many(
        `SELECT d.item_gst_rate AS gst_rate, sum(d.taxable_value) AS taxable_value, sum(d.cgst_amount) AS cgst, sum(d.sgst_amount) AS sgst, sum(d.igst_amount) AS igst, sum(d.cess_amount) AS cess
           FROM salesmgmt.sales_register_details d JOIN salesmgmt.sales_register s ON s.business_id = d.business_id AND s.id = d.sales_register_id
          WHERE ${billWhere} AND s.status = 'posted' GROUP BY d.item_gst_rate ORDER BY d.item_gst_rate`,
      ),
      many(
        `SELECT t.sales_type_name, count(*)::int AS bills, sum(s.total_amount) AS amount FROM salesmgmt.sales_register s
           JOIN salesmgmt.sales_type t ON t.business_id = s.business_id AND t.id = s.sales_type_id
          WHERE ${billWhere} AND s.status = 'posted' GROUP BY t.sales_type_name ORDER BY 3 DESC`,
      ),
      many(
        `SELECT im.item_name, sum(d.item_qty) AS qty, sum(d.item_row_total) AS amount FROM salesmgmt.sales_register_details d
           JOIN salesmgmt.sales_register s ON s.business_id = d.business_id AND s.id = d.sales_register_id
           JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
          WHERE ${billWhere} AND s.status = 'posted' GROUP BY im.item_name ORDER BY 3 DESC LIMIT 10`,
      ),
      many(
        `SELECT s.id, s.cashier_shift_code, c.counter_name, s.status, s.opening_float, s.expected_cash, s.counted_cash, s.cash_difference
           FROM salesmgmt.cashier_shift s JOIN salesmgmt.counter_master c ON c.business_id = s.business_id AND c.id = s.counter_master_id
          WHERE ${billWhere.replace(/s\.business_date/, 's.business_date')} ORDER BY s.opened_at`,
      ),
    ]);
    const [closing] = await this.sequelize.query('SELECT id, status, closed_at, closed_by FROM salesmgmt.day_end_closing WHERE business_id = $1 AND location_master_id = $2 AND business_date = $3::date', {
      bind,
      type: QueryTypes.SELECT,
      transaction,
    });

    return {
      business_date: q.business_date,
      location_master_id: q.location_master_id,
      closing: closing ?? null,
      summary: {
        bills_count: sales.bills_count,
        voids_count: sales.voids_count,
        returns_count: returns.returns_count,
        gross_sales: money(sales.gross_sales),
        returns_total: money(returns.returns_total),
        net_sales: money(D(sales.gross_sales).minus(returns.returns_total)),
        taxable_amount: money(D(sales.taxable).minus(returns.taxable)),
        tax_amount: money(D(sales.tax).minus(returns.tax)),
        discounts: money(sales.discounts),
        credit_sales: money(sales.credit_sales),
      },
      tenders,
      tax_by_rate: taxByRate,
      by_sales_type: bySalesType,
      top_items: topItems,
      shifts,
    };
  }
}
