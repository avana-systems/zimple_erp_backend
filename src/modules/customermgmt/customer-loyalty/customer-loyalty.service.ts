import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import Decimal from 'decimal.js';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { PaginationResponse } from '../../../common/dto/pagination-response.dto';
import { AdjustLoyaltyPointsDto, LoyaltyHistoryQueryDto, UpdateLoyaltySettingDto } from './customer-loyalty.dto';
import { LoyaltyEntryType, LoyaltyRedemption } from './customer-loyalty.interface';
import { CustomerLoyaltyLedgerModel, LoyaltySettingModel } from './customer-loyalty.model';

interface PostInput {
  customerId: string;
  entryType: LoyaltyEntryType;
  points: number;
  amount?: Decimal | string | null;
  salesRegisterId?: string | null;
  salesReturnRegisterId?: string | null;
  note?: string | null;
}

/**
 * Loyalty points: earned on posted bills (double on the customer's birthday by default), redeemed as a payment
 * mode at billing, reversed by voids and returns, and adjusted by hand. The balance on customer_master and the
 * ledger change together under a row lock on the customer.
 */
@Injectable()
export class CustomerLoyaltyService {
  constructor(
    @InjectModel(LoyaltySettingModel) private readonly settingsModel: typeof LoyaltySettingModel,
    @InjectModel(CustomerLoyaltyLedgerModel) private readonly ledger: typeof CustomerLoyaltyLedgerModel,
    private readonly sequelize: Sequelize,
  ) {}

  // ---------- settings ----------

  /** The business's settings; created with the defaults (1 point per ₹100, ₹1 a point, 2× on birthdays) on first use. */
  async settings(businessId: string, transaction?: Transaction): Promise<LoyaltySettingModel> {
    const existing = await this.settingsModel.findOne({ where: { business_id: businessId }, transaction });

    if (existing) return existing;

    await this.sequelize.query(
      'INSERT INTO customermgmt.loyalty_setting (business_id) VALUES ($1) ON CONFLICT (business_id) DO NOTHING',
      { bind: [businessId], transaction },
    );

    return (await this.settingsModel.findOne({ where: { business_id: businessId }, transaction }))!;
  }

  async updateSettings(auth: BusinessAuthUser, dto: UpdateLoyaltySettingDto): Promise<LoyaltySettingModel> {
    if (dto.point_value !== undefined && new Decimal(dto.point_value).lte(0)) {
      throw new BadRequestException({ message: 'point_value must be above zero', details: { code: 'INVALID_AMOUNT', field: 'point_value' } });
    }
    if (dto.birthday_multiplier !== undefined && new Decimal(dto.birthday_multiplier).lt(1)) {
      throw new BadRequestException({ message: 'birthday_multiplier must be at least 1', details: { code: 'INVALID_AMOUNT', field: 'birthday_multiplier' } });
    }

    const settings = await this.settings(auth.businessId);

    return settings.update({ ...dto, updated_by: auth.actorId });
  }

  // ---------- reading ----------

  /** Balance, its rupee value, and whether it can be redeemed now. */
  async summary(businessId: string, customerId: string) {
    const [settings, customer] = await Promise.all([this.settings(businessId), this.customer(businessId, customerId)]);

    return {
      points: customer.points,
      value: new Decimal(customer.points).times(settings.point_value).toFixed(2),
      can_redeem: settings.is_enabled && customer.points > 0 && customer.points >= settings.min_redeem_points,
      settings: {
        is_enabled: settings.is_enabled,
        points_per_100: settings.points_per_100,
        point_value: settings.point_value,
        birthday_multiplier: settings.birthday_multiplier,
        min_redeem_points: settings.min_redeem_points,
      },
    };
  }

  async history(businessId: string, customerId: string, q: LoyaltyHistoryQueryDto) {
    await this.customer(businessId, customerId);

    const { rows, count } = await this.ledger.findAndCountAll({
      where: { business_id: businessId, customer_master_id: customerId },
      order: [['created_at', 'DESC']],
      limit: q.pageSize,
      offset: (q.page - 1) * q.pageSize,
    });

    return PaginationResponse.of(rows, count, q.page, q.pageSize);
  }

  // ---------- manual adjustment ----------

  adjust(auth: BusinessAuthUser, customerId: string, dto: AdjustLoyaltyPointsDto) {
    return this.sequelize.transaction(async (transaction) => {
      const row = await this.post(auth, { customerId, entryType: 'adjust', points: dto.points, note: dto.note }, transaction);

      return { points: row.balance_after, entry: row };
    });
  }

  // ---------- billing (called by the sales modules inside their transaction) ----------

  /**
   * Checks a "Loyalty Points" payment: loyalty on, a customer on the bill, the amount a whole number of points,
   * enough points and at least the minimum balance.
   */
  async planRedeem(businessId: string, customerId: string | null, amount: Decimal, transaction: Transaction): Promise<LoyaltyRedemption> {
    const settings = await this.settings(businessId, transaction);

    if (!settings.is_enabled) throw new BadRequestException({ message: 'Loyalty points are turned off', details: { code: 'LOYALTY_DISABLED' } });
    if (!customerId) throw new BadRequestException({ message: 'Select the customer to redeem loyalty points', details: { code: 'LOYALTY_CUSTOMER_REQUIRED' } });

    const points = amount.div(settings.point_value);

    if (!points.isInteger()) {
      throw new BadRequestException({
        message: `Loyalty payments must be in steps of ${new Decimal(settings.point_value).toFixed(2)} (one point)`,
        details: { code: 'LOYALTY_AMOUNT_INVALID', point_value: settings.point_value },
      });
    }

    const { points: balance } = await this.customer(businessId, customerId, transaction);

    if (balance < settings.min_redeem_points) {
      throw new BadRequestException({
        message: `At least ${settings.min_redeem_points} points are needed to redeem (balance ${balance})`,
        details: { code: 'LOYALTY_BELOW_MINIMUM', balance, min_redeem_points: settings.min_redeem_points },
      });
    }
    if (points.gt(balance)) {
      throw new BadRequestException({ message: `Only ${balance} points available`, details: { code: 'LOYALTY_INSUFFICIENT', balance } });
    }

    return { customerId, points: points.toNumber(), amount: amount.toFixed(2) };
  }

  redeem(auth: BusinessAuthUser, redemption: LoyaltyRedemption, salesRegisterId: string, transaction: Transaction) {
    return this.post(
      auth,
      { customerId: redemption.customerId, entryType: 'redeem', points: -redemption.points, amount: redemption.amount, salesRegisterId },
      transaction,
    );
  }

  /**
   * Points for a posted bill: floor(eligible ÷ 100 × points_per_100 × birthday multiplier).
   * eligible = bill total less the part paid with points. Nothing when loyalty is off or there is no customer.
   */
  async earnForBill(
    auth: BusinessAuthUser,
    bill: { id: string; customerId: string | null; businessDate: string; eligibleAmount: Decimal },
    transaction: Transaction,
  ) {
    if (!bill.customerId) return null;

    const estimate = await this.estimateEarn(auth.businessId, bill.customerId, bill.businessDate, bill.eligibleAmount, transaction);

    if (!estimate || estimate.points <= 0) return null;

    return this.post(
      auth,
      {
        customerId: bill.customerId,
        entryType: 'earn',
        points: estimate.points,
        amount: bill.eligibleAmount,
        salesRegisterId: bill.id,
        note: estimate.birthday ? `Birthday ×${estimate.multiplier}` : null,
      },
      transaction,
    );
  }

  /**
   * Points a bill would earn, without writing (the same rule earnForBill posts): POS preview shows the customer's
   * balance and "+N pts on this bill". null when loyalty is off.
   */
  async estimateEarn(businessId: string, customerId: string, businessDate: string, eligibleAmount: Decimal, transaction?: Transaction) {
    const settings = await this.settings(businessId, transaction);

    if (!settings.is_enabled) return null;

    const customer = await this.customer(businessId, customerId, transaction);
    const birthday = !!customer.birthdate && customer.birthdate.slice(5) === businessDate.slice(5);
    const multiplier = birthday ? new Decimal(settings.birthday_multiplier) : new Decimal(1);
    const points =
      eligibleAmount.lte(0) || new Decimal(settings.points_per_100).lte(0) ? 0 : eligibleAmount.div(100).times(settings.points_per_100).times(multiplier).floor().toNumber();

    return { balance: Number(customer.points ?? 0), points: Math.max(points, 0), birthday, multiplier: multiplier.toString() };
  }

  /** Bill voided: give back redeemed points and take back earned ones (only as many as are left). */
  async reverseForBill(auth: BusinessAuthUser, salesRegisterId: string, transaction: Transaction) {
    const rows = await this.ledger.findAll({ where: { business_id: auth.businessId, sales_register_id: salesRegisterId }, transaction });

    if (!rows.length) return;

    const customerId = rows[0].customer_master_id;
    const net = (types: LoyaltyEntryType[]) => rows.filter((r) => types.includes(r.entry_type)).reduce((sum, r) => sum + r.points, 0);
    const redeemed = -net(['redeem', 'reverse_redeem']);
    const earned = net(['earn', 'reverse_earn']);

    if (redeemed > 0) {
      await this.post(auth, { customerId, entryType: 'reverse_redeem', points: redeemed, salesRegisterId, note: 'Bill voided' }, transaction);
    }
    if (earned > 0) {
      await this.post(auth, { customerId, entryType: 'reverse_earn', points: -earned, salesRegisterId, note: 'Bill voided', clip: true }, transaction);
    }
  }

  /** Return against a bill: take back the share of earned points the returned value carried. */
  async reverseForReturn(
    auth: BusinessAuthUser,
    ret: { salesRegisterId: string; salesReturnRegisterId: string; returnAmount: Decimal },
    transaction: Transaction,
  ) {
    const rows = await this.ledger.findAll({ where: { business_id: auth.businessId, sales_register_id: ret.salesRegisterId }, transaction });
    // The original earn row carries the bill value; rows restored by a cancelled return have no amount.
    const earn = rows.find((r) => r.entry_type === 'earn' && r.amount !== null);

    if (!earn || !earn.amount || new Decimal(earn.amount).lte(0)) return;

    const left = rows.filter((r) => r.entry_type === 'earn' || r.entry_type === 'reverse_earn').reduce((sum, r) => sum + r.points, 0);
    const share = new Decimal(earn.points).times(Decimal.min(ret.returnAmount, earn.amount)).div(earn.amount).floor().toNumber();
    const points = Math.min(share, left);

    if (points <= 0) return;

    await this.post(
      auth,
      {
        customerId: earn.customer_master_id,
        entryType: 'reverse_earn',
        points: -points,
        amount: ret.returnAmount,
        salesRegisterId: ret.salesRegisterId,
        salesReturnRegisterId: ret.salesReturnRegisterId,
        note: 'Goods returned',
        clip: true,
      },
      transaction,
    );
  }

  /** Return cancelled: put back the points the return took. */
  async restoreForReturnCancel(auth: BusinessAuthUser, salesReturnRegisterId: string, transaction: Transaction) {
    const rows = await this.ledger.findAll({ where: { business_id: auth.businessId, sales_return_register_id: salesReturnRegisterId }, transaction });
    const taken = -rows.reduce((sum, r) => sum + r.points, 0);

    if (taken <= 0) return;

    await this.post(
      auth,
      {
        customerId: rows[0].customer_master_id,
        entryType: 'earn',
        points: taken,
        salesRegisterId: rows[0].sales_register_id,
        salesReturnRegisterId,
        note: 'Return cancelled',
      },
      transaction,
    );
  }

  // ---------- internals ----------

  /**
   * Applies one change under a lock on the customer row. A balance may not go below zero: manual and redeem
   * entries are refused; reversals (clip) take only what is left.
   */
  private async post(auth: BusinessAuthUser, input: PostInput & { clip?: boolean }, transaction: Transaction) {
    const [row] = await this.sequelize.query<{ customer_loyalty_points: number }>(
      'SELECT customer_loyalty_points FROM customermgmt.customer_master WHERE business_id = $1 AND id = $2 FOR UPDATE',
      { bind: [auth.businessId, input.customerId], type: QueryTypes.SELECT, transaction },
    );

    if (!row) throw new NotFoundException({ message: 'Customer not found', details: { code: 'CUSTOMER_NOT_FOUND' } });

    let points = input.points;

    if (row.customer_loyalty_points + points < 0) {
      if (!input.clip) {
        throw new ConflictException({
          message: `Only ${row.customer_loyalty_points} points available`,
          details: { code: 'LOYALTY_INSUFFICIENT', balance: row.customer_loyalty_points },
        });
      }
      points = -row.customer_loyalty_points;
    }

    const balance = row.customer_loyalty_points + points;

    await this.sequelize.query(
      'UPDATE customermgmt.customer_master SET customer_loyalty_points = $3, updated_at = now() WHERE business_id = $1 AND id = $2',
      { bind: [auth.businessId, input.customerId, balance], transaction },
    );

    return this.ledger.create(
      {
        business_id: auth.businessId,
        customer_master_id: input.customerId,
        entry_type: input.entryType,
        points,
        balance_after: balance,
        amount: input.amount === undefined || input.amount === null ? null : new Decimal(input.amount).toFixed(2),
        sales_register_id: input.salesRegisterId ?? null,
        sales_return_register_id: input.salesReturnRegisterId ?? null,
        note: input.note ?? null,
        created_by: auth.actorId,
      },
      { transaction },
    );
  }

  private async customer(businessId: string, customerId: string, transaction?: Transaction) {
    const [row] = await this.sequelize.query<{ points: number; birthdate: string | null }>(
      `SELECT customer_loyalty_points AS points, to_char(customer_birthdate, 'YYYY-MM-DD') AS birthdate
         FROM customermgmt.customer_master WHERE business_id = $1 AND id = $2`,
      { bind: [businessId, customerId], type: QueryTypes.SELECT, transaction },
    );

    if (!row) throw new NotFoundException({ message: 'Customer not found', details: { code: 'CUSTOMER_NOT_FOUND' } });

    return row;
  }
}
