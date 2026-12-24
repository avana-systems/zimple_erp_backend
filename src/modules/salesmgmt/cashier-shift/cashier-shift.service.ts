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
import { CashMovementDto, CloseShiftDto, DeclareTenderDto, OpenShiftDto, ShiftQueryDto } from './cashier-shift.dto';
import { CashDrawerMovementModel, CashierShiftModel, CashierShiftTenderModel } from './cashier-shift.model';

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
    await this.sequelize.transaction(async (transaction) => {
      const shift = await this.shift(auth.businessId, id, transaction);

      this.assertOpen(shift);

      const expectedCash = await this.expectedCash(auth.businessId, shift, transaction);
      const cashMop = await this.sales.mopByType(auth.businessId, 'cash', transaction);

      // The counted cash is the cash tender declaration.
      await this.upsertTenders(auth, shift, [{ mode_of_payment_id: cashMop.id, declared_amount: dto.counted_cash, remarks: dto.closing_notes }], transaction, expectedCash);

      await shift.update(
        {
          status: 'closed',
          closed_at: new Date(),
          closed_by: auth.actorId,
          expected_cash: money(expectedCash),
          counted_cash: money(dto.counted_cash),
          cash_difference: money(D(dto.counted_cash).minus(expectedCash)),
          closing_notes: dto.closing_notes ?? null,
          updated_by: auth.actorId,
        },
        { transaction },
      );
    });

    return this.getDetail(auth.businessId, id);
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

  private async shift(businessId: string, id: string, transaction?: Transaction) {
    const shift = await this.shifts.findOne({ where: { business_id: businessId, id }, transaction, lock: transaction?.LOCK.UPDATE });

    if (!shift) throw new NotFoundException({ message: 'Shift not found', details: { code: 'SHIFT_NOT_FOUND' } });

    return shift;
  }

  private assertOpen(shift: CashierShiftModel) {
    if (shift.status !== 'open') throw new ConflictException({ message: 'Shift is closed', details: { code: 'SHIFT_CLOSED' } });
  }
}
