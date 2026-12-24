import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { D, money } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { CloseDayDto, DayEndQueryDto, DayEndReportQueryDto, ReopenDayDto } from './day-end-closing.dto';
import { DayEndClosingModel } from './day-end-closing.model';

/** Day-end closing (SRD 3.18) and the day-end report (SRD 3.19). */
@Injectable()
export class DayEndClosingService {
  constructor(
    @InjectModel(DayEndClosingModel) private readonly closings: typeof DayEndClosingModel,
    private readonly context: PostingContextService,
    private readonly sequelize: Sequelize,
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
    return this.sequelize.transaction(async (transaction) => {
      await this.context.location(auth.businessId, dto.location_master_id, transaction);

      const [open] = await this.sequelize.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM salesmgmt.cashier_shift WHERE business_id = $1 AND location_master_id = $2 AND status = 'open' AND business_date <= $3::date`,
        { bind: [auth.businessId, dto.location_master_id, dto.business_date], type: QueryTypes.SELECT, transaction },
      );

      if (open.n) throw new ConflictException({ message: `Close the ${open.n} open shift(s) first`, details: { code: 'OPEN_SHIFTS', open_shifts: open.n } });

      const r = await this.report(auth.businessId, { location_master_id: dto.location_master_id, business_date: dto.business_date }, transaction);
      const cashExpected = D(r.tenders.filter((t) => t.mop_type === 'cash').reduce((a, t) => a.plus(t.net), D(0)));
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
        cash_counted: dto.cash_counted ? money(dto.cash_counted) : null,
        cash_difference: dto.cash_counted ? money(D(dto.cash_counted).minus(cashExpected)) : null,
        tender_summary: { tenders: r.tenders },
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
    });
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
