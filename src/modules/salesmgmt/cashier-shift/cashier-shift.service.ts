import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, money } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { SalesContextService } from '../sales-document/sales-context.service';
import { CashMovementDto, CloseShiftDto, COIN_VALUES, DeclareTenderDto, NOTE_VALUES, OpenShiftDto, ShiftQueryDto } from './cashier-shift.dto';
import { CashDrawerMovementModel, CashierShiftModel, CashierShiftTenderModel } from './cashier-shift.model';

type Row = Record<string, unknown>;

export interface DenominationCount {
  kind: 'note' | 'coin';
  value: number;
  count: number;
  amount: string;
}

const bad = (message: string, code: string, extra: Row = {}) => new BadRequestException({ message, details: { code, ...extra } });

/** "Shift A", "Shift B", … by opening order on the counter that business day. */
const shiftLabelSql = `('Shift ' || chr(64 + (SELECT count(*)::int FROM salesmgmt.cashier_shift x
                         WHERE x.business_id = s.business_id AND x.counter_master_id = s.counter_master_id AND x.business_date = s.business_date AND x.opened_at <= s.opened_at)))`;

export interface TenderExpectation {
  mode_of_payment_id: string;
  mop_name: string;
  mop_type: string;
  sales: string;
  refunds: string;
  expected_amount: string;
}

/** Cashier shifts / till management (SRD 3.21), cash drawer and tender reconciliation (SRD 3.17). */
@Injectable()
export class CashierShiftService {
  constructor(
    @InjectModel(CashierShiftModel) private readonly shifts: typeof CashierShiftModel,
    @InjectModel(CashDrawerMovementModel) private readonly movements: typeof CashDrawerMovementModel,
    @InjectModel(CashierShiftTenderModel) private readonly tenders: typeof CashierShiftTenderModel,
    private readonly sales: SalesContextService,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string, q: ShiftQueryDto) {
    const w = new SqlWhere('s.business_id = $1', businessId)
      .add('s.location_master_id = ?', q.location_master_id)
      .add('s.counter_master_id = ?', q.counter_master_id)
      .add('s.status = ?', q.status)
      .add('s.business_date = ?::date', q.business_date);

    return sqlPage(
      this.sequelize,
      `SELECT s.*, c.counter_name FROM salesmgmt.cashier_shift s
         JOIN salesmgmt.counter_master c ON c.business_id = s.business_id AND c.id = s.counter_master_id
        WHERE ${w.sql}`,
      w.bind,
      's.opened_at DESC',
      q.page,
      q.pageSize,
    );
  }

  async getDetail(businessId: string, id: string) {
    const shift = await this.shift(businessId, id);
    const [movements, tenders, expected] = await Promise.all([
      this.movements.findAll({ where: { business_id: businessId, cashier_shift_id: id }, order: [['created_at', 'ASC']] }),
      this.tenders.findAll({ where: { business_id: businessId, cashier_shift_id: id } }),
      this.expected(businessId, shift),
    ]);

    return { ...shift.toJSON(), cash_movements: movements, tenders, expected };
  }

  open(auth: BusinessAuthUser, dto: OpenShiftDto) {
    return this.sequelize.transaction(async (transaction) => {
      const [counter] = await this.sequelize.query<{ id: string; location_master_id: string; is_active: boolean }>(
        'SELECT id, location_master_id, is_active FROM salesmgmt.counter_master WHERE business_id = $1 AND id = $2',
        { bind: [auth.businessId, dto.counter_master_id], type: QueryTypes.SELECT, transaction },
      );

      if (!counter?.is_active) throw new BadRequestException({ message: 'Counter not found or inactive', details: { code: 'COUNTER_INVALID' } });
      if (D(dto.opening_float).isNegative()) throw new BadRequestException({ message: 'Opening float cannot be negative', details: { code: 'INVALID_AMOUNT' } });

      const date = dto.business_date ?? todayIst();

      await this.sales.assertDayOpen(auth.businessId, counter.location_master_id, date, transaction);

      const [open] = await this.sequelize.query<{ id: string }>(
        `SELECT id FROM salesmgmt.cashier_shift WHERE business_id = $1 AND counter_master_id = $2 AND status = 'open'`,
        { bind: [auth.businessId, counter.id], type: QueryTypes.SELECT, transaction },
      );

      if (open) throw new ConflictException({ message: 'This counter already has an open shift', details: { code: 'SHIFT_ALREADY_OPEN', cashier_shift_id: open.id } });

      return this.shifts.create(
        {
          business_id: auth.businessId,
          cashier_shift_code: await nextBusinessCode(this.sequelize, transaction, 'salesmgmt.cashier_shift', 'cashier_shift_code', auth.businessId),
          location_master_id: counter.location_master_id,
          counter_master_id: counter.id,
          employee_master_id: auth.employeeId,
          business_date: date,
          opened_by: auth.actorId,
          opening_float: money(dto.opening_float),
          status: 'open',
          created_by: auth.actorId,
        },
        { transaction },
      );
    });
  }

  async cashMovement(auth: BusinessAuthUser, id: string, dto: CashMovementDto) {
    await this.sequelize.transaction(async (transaction) => {
      const shift = await this.shift(auth.businessId, id, transaction);

      this.assertOpen(shift);
      if (dto.movement_type !== 'drawer_open' && (!dto.amount || D(dto.amount).lte(0))) {
        throw new BadRequestException({ message: 'A positive amount is required', details: { code: 'INVALID_AMOUNT' } });
      }
      if (dto.movement_type === 'cash_out') {
        const cash = await this.expectedCash(auth.businessId, shift, transaction);

        if (D(dto.amount!).gt(cash)) throw new BadRequestException({ message: `Only ${money(cash)} cash is expected in the drawer`, details: { code: 'INSUFFICIENT_CASH' } });
      }

      await this.movements.create(
        { business_id: auth.businessId, cashier_shift_id: id, movement_type: dto.movement_type, amount: money(dto.amount ?? 0), reason: dto.reason, created_by: auth.actorId },
        { transaction },
      );
    });

    return this.getDetail(auth.businessId, id);
  }

  async declareTender(auth: BusinessAuthUser, id: string, dto: DeclareTenderDto) {
    await this.sequelize.transaction(async (transaction) => {
      const shift = await this.shift(auth.businessId, id, transaction);

      this.assertOpen(shift);
      await this.upsertTenders(auth, shift, dto.tenders, transaction);
    });

    return this.getDetail(auth.businessId, id);
  }

  async close(auth: BusinessAuthUser, id: string, dto: CloseShiftDto) {
    await this.sequelize.transaction((t) => this.closeInTransaction(auth, id, dto, t));

    return { ...(await this.getDetail(auth.businessId, id)), closing: await this.closing(auth.businessId, id) };
  }

  /**
   * Closes the shift: counted cash from the denomination counter (+ loose cash) or counted_cash (both = must agree),
   * non-cash tender declarations, and the split of the counted cash into safe drop and retained float.
   */
  async closeInTransaction(auth: BusinessAuthUser, id: string, dto: CloseShiftDto, transaction: Transaction): Promise<CashierShiftModel> {
    const shift = await this.shift(auth.businessId, id, transaction);

    this.assertOpen(shift);

    const counted = this.countedCash(dto);
    const expectedCash = await this.expectedCash(auth.businessId, shift, transaction);
    const cashMop = await this.sales.mopByType(auth.businessId, 'cash', transaction);
    const nonCash = dto.tenders ?? [];

    if (nonCash.some((t) => t.mode_of_payment_id === cashMop.id)) {
      throw bad('Cash is counted with the denominations / counted_cash, not as a tender line', 'CASH_IN_TENDERS', { field: 'tenders' });
    }

    // Safe drop + retained float = the counted cash; one given, the other is the rest.
    let safeDrop = dto.safe_drop_amount !== undefined ? D(dto.safe_drop_amount) : null;
    let retained = dto.retained_float !== undefined ? D(dto.retained_float) : null;

    if (safeDrop && retained && !safeDrop.plus(retained).eq(counted)) {
      throw bad(`Safe drop (${money(safeDrop)}) + retained float (${money(retained)}) must equal the counted cash (${money(counted)})`, 'CASH_SPLIT_MISMATCH');
    }
    if (safeDrop && !retained) retained = counted.minus(safeDrop);
    if (retained && !safeDrop) safeDrop = counted.minus(retained);
    if ((safeDrop && safeDrop.isNegative()) || (retained && retained.isNegative())) {
      throw bad(`Safe drop and retained float cannot exceed the counted cash (${money(counted)})`, 'CASH_SPLIT_MISMATCH');
    }

    if (nonCash.length) await this.upsertTenders(auth, shift, nonCash, transaction);
    // The counted cash is the cash tender declaration.
    await this.upsertTenders(auth, shift, [{ mode_of_payment_id: cashMop.id, declared_amount: money(counted), remarks: dto.closing_notes }], transaction, expectedCash);

    await shift.update(
      {
        status: 'closed',
        closed_at: new Date(),
        closed_by: auth.actorId,
        expected_cash: money(expectedCash),
        counted_cash: money(counted),
        cash_difference: money(counted.minus(expectedCash)),
        closing_notes: dto.closing_notes ?? null,
        updated_by: auth.actorId,
      },
      { transaction },
    );
    // Denomination columns are read with raw SQL (not on the model) so shift reads work on databases without migration 20261224000800.
    await this.sequelize.query(
      `UPDATE salesmgmt.cashier_shift SET cash_denominations = $3::jsonb, loose_cash = $4, safe_drop_amount = $5, retained_float = $6 WHERE business_id = $1 AND id = $2`,
      {
        bind: [auth.businessId, id, dto.denominations ? JSON.stringify(this.denominationRows(dto)) : null, money(dto.loose_cash ?? 0), safeDrop ? money(safeDrop) : null, retained ? money(retained) : null],
        transaction,
      },
    );

    return shift;
  }

  /**
   * Day-End Closing screen for one shift: header ("POS Terminal 04 • Shift A • Open"), Drawer Reconciliation (opening
   * float, cash sales with bill count, collections, advances, cash in, refunds / paid out, expected, counted, variance),
   * the denomination counter (saved counts once closed), Non-Cash Tenders & Handover (UPI / card / bank expected and
   * declared, Khata / credit sales), safe drop / retained float, and whether submitting will also close the day.
   */
  async closing(businessId: string, id: string) {
    const shift = await this.shift(businessId, id);
    const [[head], [cash], [credit], expected, declared, [day]] = await Promise.all([
      this.sequelize.query<Row>(
        `SELECT s.id, s.cashier_shift_code, ${shiftLabelSql} AS shift_label, s.status, s.business_date, s.opened_at, s.closed_at, s.location_master_id, l.location_name,
                s.counter_master_id, c.counter_name, s.employee_master_id, trim(e.first_name || ' ' || coalesce(e.last_name, '')) AS cashier_name,
                s.opening_float, s.expected_cash, s.counted_cash, s.cash_difference, s.closing_notes,
                s.cash_denominations, s.loose_cash, s.safe_drop_amount, s.retained_float
           FROM salesmgmt.cashier_shift s
           JOIN salesmgmt.counter_master c ON c.business_id = s.business_id AND c.id = s.counter_master_id
           JOIN mastercreations.location_master l ON l.business_id = s.business_id AND l.id = s.location_master_id
           LEFT JOIN mastercreations.employee_master e ON e.business_id = s.business_id AND e.id = s.employee_master_id
          WHERE s.business_id = $1 AND s.id = $2`,
        { bind: [businessId, id], type: QueryTypes.SELECT },
      ),
      // Cash through this till, split the way the drawer card shows it.
      this.sequelize.query<Row>(
        `WITH cash AS (SELECT id FROM accounts.mode_of_payment WHERE business_id = $1 AND mop_type = 'cash')
         SELECT
           (SELECT count(*)::int FROM salesmgmt.sales_register s WHERE s.business_id = $1 AND s.cashier_shift_id = $2 AND s.status = 'posted') AS bills_count,
           (SELECT count(DISTINCT m.sales_register_id)::int FROM salesmgmt.sales_register_mop m JOIN salesmgmt.sales_register s ON s.business_id = m.business_id AND s.id = m.sales_register_id
             WHERE m.business_id = $1 AND m.cashier_shift_id = $2 AND NOT m.is_collection AND s.status = 'posted' AND m.mode_of_payment_id IN (SELECT id FROM cash)) AS cash_bills_count,
           COALESCE((SELECT sum(m.mop_id_amount) FROM salesmgmt.sales_register_mop m JOIN salesmgmt.sales_register s ON s.business_id = m.business_id AND s.id = m.sales_register_id
             WHERE m.business_id = $1 AND m.cashier_shift_id = $2 AND NOT m.is_collection AND s.status = 'posted' AND m.mode_of_payment_id IN (SELECT id FROM cash)), 0) AS cash_sales,
           COALESCE((SELECT sum(m.mop_id_amount) FROM salesmgmt.sales_register_mop m JOIN salesmgmt.sales_register s ON s.business_id = m.business_id AND s.id = m.sales_register_id
             WHERE m.business_id = $1 AND m.cashier_shift_id = $2 AND m.is_collection AND s.status = 'posted' AND m.mode_of_payment_id IN (SELECT id FROM cash)), 0) AS cash_collections,
           COALESCE((SELECT sum(a.amount) FROM salesmgmt.sales_order_advance a WHERE a.business_id = $1 AND a.cashier_shift_id = $2 AND a.mode_of_payment_id IN (SELECT id FROM cash)), 0) AS cash_advances,
           COALESCE((SELECT sum(r.mop_id_amount) FROM salesmgmt.sales_return_register_mop r JOIN salesmgmt.sales_return_register h ON h.business_id = r.business_id AND h.id = r.sales_return_register_id
             WHERE r.business_id = $1 AND r.cashier_shift_id = $2 AND h.status = 'posted' AND r.mode_of_payment_id IN (SELECT id FROM cash)), 0) AS cash_refunds,
           COALESCE((SELECT sum(a.refunded_amount) FROM salesmgmt.sales_order_advance a WHERE a.business_id = $1 AND a.refund_shift_id = $2 AND a.mode_of_payment_id IN (SELECT id FROM cash)), 0) AS advance_refunds,
           COALESCE((SELECT sum(amount) FROM salesmgmt.cash_drawer_movement WHERE business_id = $1 AND cashier_shift_id = $2 AND movement_type = 'cash_in'), 0) AS cash_in,
           COALESCE((SELECT sum(amount) FROM salesmgmt.cash_drawer_movement WHERE business_id = $1 AND cashier_shift_id = $2 AND movement_type = 'cash_out'), 0) AS cash_out,
           (SELECT count(*)::int FROM salesmgmt.cash_drawer_movement WHERE business_id = $1 AND cashier_shift_id = $2 AND movement_type = 'drawer_open') AS drawer_opens`,
        { bind: [businessId, id], type: QueryTypes.SELECT },
      ),
      // Khata / credit: what the shift's bills left unpaid at the till (later collections not deducted).
      this.sequelize.query<{ credit_sales: string; credit_bills: number }>(
        `SELECT COALESCE(sum(GREATEST(s.total_amount - COALESCE(p.paid, 0), 0)), 0) AS credit_sales,
                count(*) FILTER (WHERE s.total_amount - COALESCE(p.paid, 0) > 0)::int AS credit_bills
           FROM salesmgmt.sales_register s
           LEFT JOIN LATERAL (SELECT sum(m.mop_id_amount) AS paid FROM salesmgmt.sales_register_mop m
                               WHERE m.business_id = s.business_id AND m.sales_register_id = s.id AND NOT m.is_collection) p ON true
          WHERE s.business_id = $1 AND s.cashier_shift_id = $2 AND s.status = 'posted'`,
        { bind: [businessId, id], type: QueryTypes.SELECT },
      ),
      this.expected(businessId, shift),
      this.tenders.findAll({ where: { business_id: businessId, cashier_shift_id: id } }),
      this.sequelize.query<{ other_open_shifts: number; day_status: string | null }>(
        `SELECT (SELECT count(*)::int FROM salesmgmt.cashier_shift x WHERE x.business_id = $1 AND x.location_master_id = $2 AND x.status = 'open'
                  AND x.business_date <= $3::date AND x.id <> $4) AS other_open_shifts,
                (SELECT status FROM salesmgmt.day_end_closing d WHERE d.business_id = $1 AND d.location_master_id = $2 AND d.business_date = $3::date) AS day_status`,
        { bind: [businessId, shift.location_master_id, shift.business_date, id], type: QueryTypes.SELECT },
      ),
    ]);
    const n = (k: string) => D(cash[k] as string);
    const paidOut = n('cash_refunds').plus(n('advance_refunds')).plus(n('cash_out'));
    const expectedCash = D(head.opening_float as string).plus(n('cash_sales')).plus(n('cash_collections')).plus(n('cash_advances')).plus(n('cash_in')).minus(paidOut);
    const saved = (head.cash_denominations as { kind: 'note' | 'coin'; value: number; count: number }[] | null) ?? [];
    const countOf = (kind: string, value: number) => saved.find((d) => d.kind === kind && d.value === value)?.count ?? 0;
    const template = (kind: 'note' | 'coin', values: readonly number[]): DenominationCount[] =>
      values.map((value) => ({ kind, value, count: countOf(kind, value), amount: money(D(value).times(countOf(kind, value))) }));
    const notes = template('note', NOTE_VALUES);
    const coins = template('coin', COIN_VALUES);
    const denominationTotal = [...notes, ...coins].reduce((acc, d) => acc.plus(d.amount), D(0));
    const declaredOf = new Map(declared.map((d) => [d.mode_of_payment_id, d]));
    const closed = shift.status === 'closed';
    const variance = closed ? D(head.counted_cash as string).minus(head.expected_cash as string) : null;

    return {
      shift: {
        id,
        cashier_shift_code: head.cashier_shift_code,
        shift_label: head.shift_label,
        status: head.status,
        business_date: head.business_date,
        opened_at: head.opened_at,
        closed_at: head.closed_at,
        location: { id: head.location_master_id, location_name: head.location_name },
        counter: { id: head.counter_master_id, counter_name: head.counter_name },
        cashier: { employee_master_id: head.employee_master_id, name: head.cashier_name || null },
      },
      drawer: {
        opening_float: money(head.opening_float as string),
        cash_sales: money(n('cash_sales')),
        bills_count: cash.bills_count,
        cash_bills_count: cash.cash_bills_count,
        cash_collections: money(n('cash_collections')),
        cash_advances: money(n('cash_advances')),
        cash_in: money(n('cash_in')),
        cash_refunds: money(n('cash_refunds').plus(n('advance_refunds'))),
        cash_out: money(n('cash_out')),
        /** "Cash Refunds / Paid Out": return refunds + advance refunds + cash out. */
        refunds_paid_out: money(paidOut),
        drawer_opens: cash.drawer_opens,
        expected_cash: money(closed ? D(head.expected_cash as string) : expectedCash),
        counted_cash: closed ? money(head.counted_cash as string) : null,
        variance: variance ? money(variance) : null,
        /** matched | short | excess; null while open. */
        variance_status: variance ? (variance.isZero() ? 'matched' : variance.isNegative() ? 'short' : 'excess') : null,
      },
      denominations: {
        notes,
        coins,
        loose_cash: money(head.loose_cash as string ?? 0),
        total: money(denominationTotal.plus(D((head.loose_cash as string) ?? 0))),
      },
      non_cash: expected
        // Money to settle / hand over: not cash (counted above), not credit-note or loyalty redemptions.
        .filter((e) => !['cash', 'credit_note', 'loyalty_points'].includes(e.mop_type))
        .map((e) => {
          const d = declaredOf.get(e.mode_of_payment_id);

          return { ...e, declared_amount: d ? money(d.declared_amount) : null, difference_amount: d ? money(d.difference_amount) : null };
        }),
      khata_credit: { amount: money(credit.credit_sales), bills: credit.credit_bills },
      handover: {
        safe_drop_amount: head.safe_drop_amount ? money(head.safe_drop_amount as string) : null,
        retained_float: head.retained_float ? money(head.retained_float as string) : null,
        closing_notes: head.closing_notes ?? null,
      },
      day: {
        business_date: head.business_date,
        status: day.day_status ?? 'open',
        other_open_shifts: day.other_open_shifts,
        /** Submit & Close Day closes the day too when this is the last open shift. */
        closes_day_on_submit: !closed && day.other_open_shifts === 0 && day.day_status !== 'closed',
      },
    };
  }

  /** Last retained float on the counter ("₹5,000 retained as next day opening float"), offered when the next shift opens. */
  async suggestedOpeningFloat(businessId: string, counterId: string): Promise<string | null> {
    const [row] = await this.sequelize.query<{ retained_float: string | null }>(
      `SELECT retained_float FROM salesmgmt.cashier_shift WHERE business_id = $1 AND counter_master_id = $2 AND status = 'closed' ORDER BY closed_at DESC NULLS LAST LIMIT 1`,
      { bind: [businessId, counterId], type: QueryTypes.SELECT },
    );

    return row?.retained_float ? money(row.retained_float) : null;
  }

  /** Counted cash from the denominations (+ loose cash) or counted_cash; both given = must agree. */
  private countedCash(dto: CloseShiftDto) {
    if (!dto.denominations && dto.counted_cash === undefined) throw bad('Give the denomination count or counted_cash', 'COUNTED_CASH_REQUIRED', { field: 'denominations' });
    if (D(dto.loose_cash ?? 0).isNegative()) throw bad('Loose cash cannot be negative', 'INVALID_AMOUNT', { field: 'loose_cash' });

    if (!dto.denominations) return D(dto.counted_cash!).plus(0);

    const total = this.denominationRows(dto).reduce((acc, d) => acc.plus(d.amount), D(0)).plus(D(dto.loose_cash ?? 0));

    if (dto.counted_cash !== undefined && !D(dto.counted_cash).eq(total)) {
      throw bad(`Denominations add up to ${money(total)}, not ${money(dto.counted_cash)}`, 'DENOMINATION_MISMATCH', { denomination_total: money(total) });
    }

    return total;
  }

  private denominationRows(dto: CloseShiftDto): DenominationCount[] {
    const seen = new Set<string>();

    return (dto.denominations ?? []).map((d) => {
      const allowed: readonly number[] = d.kind === 'note' ? NOTE_VALUES : COIN_VALUES;

      if (!allowed.includes(d.value)) throw bad(`₹${d.value} is not a ${d.kind}`, 'INVALID_DENOMINATION', { field: 'denominations' });
      if (seen.has(`${d.kind}:${d.value}`)) throw bad(`₹${d.value} ${d.kind} is listed twice`, 'DUPLICATE_DENOMINATION', { field: 'denominations' });
      seen.add(`${d.kind}:${d.value}`);

      return { kind: d.kind, value: d.value, count: d.count, amount: money(D(d.value).times(d.count)) };
    });
  }

  /** Expected amount per payment mode: bill payments and collections less refunds (cash also adds float and cash in/out). */
  async expected(businessId: string, shift: CashierShiftModel, transaction?: Transaction): Promise<TenderExpectation[]> {
    const rows = await this.sequelize.query<{ mode_of_payment_id: string; mop_name: string; mop_type: string; sales: string; refunds: string }>(
      `SELECT p.id AS mode_of_payment_id, p.mop_name, p.mop_type,
              COALESCE((SELECT sum(m.mop_id_amount) FROM salesmgmt.sales_register_mop m JOIN salesmgmt.sales_register s ON s.business_id = m.business_id AND s.id = m.sales_register_id
                         WHERE m.business_id = p.business_id AND m.cashier_shift_id = $2 AND m.mode_of_payment_id = p.id AND s.status = 'posted'), 0)
              + COALESCE((SELECT sum(a.amount) FROM salesmgmt.sales_order_advance a
                           WHERE a.business_id = p.business_id AND a.cashier_shift_id = $2 AND a.mode_of_payment_id = p.id), 0) AS sales,
              COALESCE((SELECT sum(r.mop_id_amount) FROM salesmgmt.sales_return_register_mop r JOIN salesmgmt.sales_return_register h ON h.business_id = r.business_id AND h.id = r.sales_return_register_id
                         WHERE r.business_id = p.business_id AND r.cashier_shift_id = $2 AND r.mode_of_payment_id = p.id AND h.status = 'posted'), 0)
              + COALESCE((SELECT sum(a.refunded_amount) FROM salesmgmt.sales_order_advance a
                           WHERE a.business_id = p.business_id AND a.refund_shift_id = $2 AND a.mode_of_payment_id = p.id), 0) AS refunds
         FROM accounts.mode_of_payment p WHERE p.business_id = $1 AND p.mop_type NOT IN ('credit')
        ORDER BY p.mop_code`,
      { bind: [businessId, shift.id], type: QueryTypes.SELECT, transaction },
    );
    const drawer = await this.drawerNet(businessId, shift.id, transaction);

    return rows.map((r) => {
      let expected = D(r.sales).minus(r.refunds);

      if (r.mop_type === 'cash') expected = expected.plus(shift.opening_float).plus(drawer);

      return { ...r, sales: money(r.sales), refunds: money(r.refunds), expected_amount: money(expected) };
    });
  }

  private async expectedCash(businessId: string, shift: CashierShiftModel, transaction: Transaction) {
    const rows = await this.expected(businessId, shift, transaction);

    return rows.filter((r) => r.mop_type === 'cash').reduce((acc, r) => acc.plus(r.expected_amount), D(0));
  }

  private async drawerNet(businessId: string, shiftId: string, transaction?: Transaction) {
    const [row] = await this.sequelize.query<{ net: string }>(
      `SELECT COALESCE(sum(CASE movement_type WHEN 'cash_in' THEN amount WHEN 'cash_out' THEN -amount ELSE 0 END), 0) AS net
         FROM salesmgmt.cash_drawer_movement WHERE business_id = $1 AND cashier_shift_id = $2`,
      { bind: [businessId, shiftId], type: QueryTypes.SELECT, transaction },
    );

    return D(row.net);
  }

  private async upsertTenders(
    auth: BusinessAuthUser,
    shift: CashierShiftModel,
    lines: { mode_of_payment_id: string; declared_amount: string; remarks?: string }[],
    transaction: Transaction,
    cashOverride?: ReturnType<typeof D>,
  ) {
    const expected = await this.expected(auth.businessId, shift, transaction);

    for (const line of lines) {
      const exp = expected.find((e) => e.mode_of_payment_id === line.mode_of_payment_id);

      if (!exp) throw new BadRequestException({ message: 'Unknown payment mode for tender', details: { code: 'MOP_NOT_FOUND' } });

      const expectedAmount = exp.mop_type === 'cash' && cashOverride ? cashOverride : D(exp.expected_amount);
      const values = {
        expected_amount: money(expectedAmount),
        declared_amount: money(line.declared_amount),
        difference_amount: money(D(line.declared_amount).minus(expectedAmount)),
        remarks: line.remarks ?? null,
      };
      const existing = await this.tenders.findOne({ where: { business_id: auth.businessId, cashier_shift_id: shift.id, mode_of_payment_id: line.mode_of_payment_id }, transaction });

      if (existing) await existing.update(values, { transaction });
      else await this.tenders.create({ business_id: auth.businessId, cashier_shift_id: shift.id, mode_of_payment_id: line.mode_of_payment_id, ...values }, { transaction });
    }
  }

  /** The shift row (no lock), for reports that reuse expected(). */
  model(businessId: string, id: string) {
    return this.shift(businessId, id);
  }

  private async shift(businessId: string, id: string, transaction?: Transaction) {
    const shift = await this.shifts.findOne({ where: { business_id: businessId, id }, transaction, lock: transaction?.LOCK.UPDATE });

    if (!shift) throw new NotFoundException({ message: 'Shift not found', details: { code: 'SHIFT_NOT_FOUND' } });

    return shift;
  }

  private assertOpen(shift: CashierShiftModel) {
    if (shift.status !== 'open') throw new ConflictException({ message: 'Shift is closed', details: { code: 'SHIFT_CLOSED' } });
  }
}
