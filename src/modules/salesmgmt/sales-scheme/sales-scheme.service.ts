import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { D } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import {
  CreateSalesCouponDto,
  CreateSalesSchemeDto,
  SalesCouponQueryDto,
  SalesSchemeQueryDto,
  SchemeTargetDto,
  UpdateSalesCouponDto,
  UpdateSalesSchemeDto,
} from './sales-scheme.dto';
import { CouponRule, SchemeRule, SchemeTarget } from './sales-scheme.engine';
import { SCHEME_BENEFITS } from './sales-scheme.interface';
import { SalesCouponModel, SalesSchemeModel, SalesSchemeTargetModel } from './sales-scheme.model';

const TARGET_TABLE: Record<string, string> = {
  item: 'inventorymgmt.item_master',
  category: 'inventorymgmt.item_category',
  group: 'inventorymgmt.item_group',
  sub_group: 'inventorymgmt.item_sub_group',
  brand: 'inventorymgmt.item_brand',
};

const bad = (message: string, code: string, field?: string): never => {
  throw new BadRequestException({ message, details: { code, ...(field ? { field } : {}) } });
};

/** Moment a bill is priced at: IST date, time of day and ISO weekday. */
export interface PricingMoment {
  date: string;
  time: string;
  isoDow: number;
}

export function pricingMoment(at?: Date | string | null): PricingMoment {
  const d = at ? new Date(at) : new Date();
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', hour12: false })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  const dow = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[parts.weekday as string] ?? 1;

  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour === '24' ? '00' : parts.hour}:${parts.minute}:${parts.second}`, isoDow: dow };
}

/**
 * POS schemes and coupons: masters (CRUD) and the live rule set the billing engine prices a cart with.
 * The arithmetic itself is in sales-scheme.engine.ts.
 */
@Injectable()
export class SalesSchemeService {
  constructor(
    @InjectModel(SalesSchemeModel) private readonly schemes: typeof SalesSchemeModel,
    @InjectModel(SalesSchemeTargetModel) private readonly targets: typeof SalesSchemeTargetModel,
    @InjectModel(SalesCouponModel) private readonly coupons: typeof SalesCouponModel,
    private readonly sequelize: Sequelize,
  ) {}

  // ------------------------------------------------------------------ schemes

  listSchemes(businessId: string, q: SalesSchemeQueryDto) {
    const today = todayIst();
    const w = new SqlWhere('s.business_id = $1', businessId)
      .add('s.scheme_type = ?', q.scheme_type)
      .add('(s.scheme_name ILIKE ? OR s.scheme_label ILIKE ?)', q.search ? `%${q.search}%` : undefined)
      .add(
        `(NOT EXISTS (SELECT 1 FROM salesmgmt.sales_scheme_target t WHERE t.business_id = s.business_id AND t.sales_scheme_id = s.id)
          OR EXISTS (SELECT 1 FROM salesmgmt.sales_scheme_target t JOIN inventorymgmt.item_master im ON im.business_id = t.business_id AND im.id = ?
                      WHERE t.business_id = s.business_id AND t.sales_scheme_id = s.id
                        AND ((t.target_type = 'item' AND t.target_id = im.id) OR (t.target_type = 'category' AND t.target_id = im.item_category_id)
                          OR (t.target_type = 'group' AND t.target_id = im.item_group_id) OR (t.target_type = 'sub_group' AND t.target_id = im.item_sub_group_id)
                          OR (t.target_type = 'brand' AND t.target_id = im.item_brand_id))))`,
        q.item_master_id,
      );

    if (q.status === 'active') w.raw('s.is_active');
    if (q.status === 'inactive') w.raw('NOT s.is_active');
    if (q.status === 'live') w.add('s.is_active AND s.valid_from <= ?::date AND (s.valid_to IS NULL OR s.valid_to >= ?::date)', today);

    return sqlPage(
      this.sequelize,
      `SELECT s.*, (SELECT count(*)::int FROM salesmgmt.sales_scheme_target t WHERE t.business_id = s.business_id AND t.sales_scheme_id = s.id) AS target_count
         FROM salesmgmt.sales_scheme s WHERE ${w.sql}`,
      w.bind,
      's.is_active DESC, s.priority DESC, s.sales_scheme_code DESC',
      q.page,
      q.pageSize,
    );
  }

  async getScheme(businessId: string, id: string) {
    const scheme = await this.schemes.findOne({ where: { business_id: businessId, id } });

    if (!scheme) throw new NotFoundException({ message: 'Scheme not found', details: { code: 'SCHEME_NOT_FOUND' } });

    const targets = await this.sequelize.query(
      `SELECT t.id, t.target_type, t.target_id, t.applies_to,
              COALESCE(im.item_name, c.item_category_name, g.item_group_name, sg.item_sub_group_name, b.item_brand_name) AS target_name
         FROM salesmgmt.sales_scheme_target t
         LEFT JOIN inventorymgmt.item_master im ON t.target_type = 'item' AND im.business_id = t.business_id AND im.id = t.target_id
         LEFT JOIN inventorymgmt.item_category c ON t.target_type = 'category' AND c.business_id = t.business_id AND c.id = t.target_id
         LEFT JOIN inventorymgmt.item_group g ON t.target_type = 'group' AND g.business_id = t.business_id AND g.id = t.target_id
         LEFT JOIN inventorymgmt.item_sub_group sg ON t.target_type = 'sub_group' AND sg.business_id = t.business_id AND sg.id = t.target_id
         LEFT JOIN inventorymgmt.item_brand b ON t.target_type = 'brand' AND b.business_id = t.business_id AND b.id = t.target_id
        WHERE t.business_id = $1 AND t.sales_scheme_id = $2 ORDER BY t.applies_to, t.target_type`,
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );

    return { ...scheme.toJSON(), targets };
  }

  async createScheme(auth: BusinessAuthUser, dto: CreateSalesSchemeDto) {
    const { targets = [], ...fields } = dto;

    this.validateScheme({ ...fields, benefit_value: fields.benefit_value ?? '0' }, targets);

    const id = await this.sequelize.transaction(async (transaction) => {
      await this.assertTargets(auth.businessId, targets, transaction);
      if (fields.location_master_id) await this.assertLocation(auth.businessId, fields.location_master_id, transaction);

      const row = await this.schemes.create(
        {
          ...fields,
          benefit_value: fields.benefit_value ?? '0',
          business_id: auth.businessId,
          sales_scheme_code: await nextBusinessCode(this.sequelize, transaction, 'salesmgmt.sales_scheme', 'sales_scheme_code', auth.businessId),
          created_by: auth.actorId,
        },
        { transaction },
      );

      await this.replaceTargets(auth.businessId, row.id, targets, transaction);

      return row.id;
    });

    return this.getScheme(auth.businessId, id);
  }

  async updateScheme(auth: BusinessAuthUser, id: string, dto: UpdateSalesSchemeDto) {
    const { targets, ...fields } = dto;

    await this.sequelize.transaction(async (transaction) => {
      const row = await this.schemes.findOne({ where: { business_id: auth.businessId, id }, transaction, lock: transaction.LOCK.UPDATE });

      if (!row) throw new NotFoundException({ message: 'Scheme not found', details: { code: 'SCHEME_NOT_FOUND' } });

      const currentTargets = targets ?? ((await this.targets.findAll({ where: { business_id: auth.businessId, sales_scheme_id: id }, transaction })) as unknown as SchemeTargetDto[]);

      this.validateScheme({ ...row.toJSON(), ...fields } as CreateSalesSchemeDto, currentTargets);
      if (targets) await this.assertTargets(auth.businessId, targets, transaction);
      if (fields.location_master_id) await this.assertLocation(auth.businessId, fields.location_master_id, transaction);

      await row.update({ ...fields, updated_by: auth.actorId }, { transaction });
      if (targets) await this.replaceTargets(auth.businessId, id, targets, transaction);
    });

    return this.getScheme(auth.businessId, id);
  }

  // ------------------------------------------------------------------ coupons

  listCoupons(businessId: string, q: SalesCouponQueryDto) {
    const today = todayIst();
    const w = new SqlWhere('c.business_id = $1', businessId).add('(c.coupon_code ILIKE ? OR c.coupon_name ILIKE ?)', q.search ? `%${q.search}%` : undefined);

    if (q.status === 'active') w.raw('c.is_active');
    if (q.status === 'inactive') w.raw('NOT c.is_active');
    if (q.status === 'live') w.add('c.is_active AND c.valid_from <= ?::date AND (c.valid_to IS NULL OR c.valid_to >= ?::date)', today);

    return sqlPage(
      this.sequelize,
      `SELECT c.*, (SELECT count(*)::int FROM salesmgmt.sales_register s WHERE s.business_id = c.business_id AND s.sales_coupon_id = c.id AND s.status = 'posted') AS used_count
         FROM salesmgmt.sales_coupon c WHERE ${w.sql}`,
      w.bind,
      'c.is_active DESC, c.sales_coupon_code DESC',
      q.page,
      q.pageSize,
    );
  }

  async getCoupon(businessId: string, id: string) {
    const coupon = await this.coupons.findOne({ where: { business_id: businessId, id } });

    if (!coupon) throw new NotFoundException({ message: 'Coupon not found', details: { code: 'COUPON_NOT_FOUND' } });

    const [{ used_count }] = await this.sequelize.query<{ used_count: number }>(
      `SELECT count(*)::int AS used_count FROM salesmgmt.sales_register WHERE business_id = $1 AND sales_coupon_id = $2 AND status = 'posted'`,
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );

    return { ...coupon.toJSON(), used_count };
  }

  async createCoupon(auth: BusinessAuthUser, dto: CreateSalesCouponDto) {
    this.validateCoupon(dto);

    const id = await this.sequelize.transaction(async (transaction) => {
      if (dto.location_master_id) await this.assertLocation(auth.businessId, dto.location_master_id, transaction);
      if (await this.coupons.findOne({ where: { business_id: auth.businessId, coupon_code: dto.coupon_code }, transaction })) {
        throw new ConflictException({ message: `Coupon ${dto.coupon_code} already exists`, details: { code: 'DUPLICATE_COUPON', field: 'coupon_code' } });
      }

      const row = await this.coupons.create(
        {
          ...dto,
          business_id: auth.businessId,
          sales_coupon_code: await nextBusinessCode(this.sequelize, transaction, 'salesmgmt.sales_coupon', 'sales_coupon_code', auth.businessId),
          created_by: auth.actorId,
        },
        { transaction },
      );

      return row.id;
    });

    return this.getCoupon(auth.businessId, id);
  }

  async updateCoupon(auth: BusinessAuthUser, id: string, dto: UpdateSalesCouponDto) {
    await this.sequelize.transaction(async (transaction) => {
      const row = await this.coupons.findOne({ where: { business_id: auth.businessId, id }, transaction, lock: transaction.LOCK.UPDATE });

      if (!row) throw new NotFoundException({ message: 'Coupon not found', details: { code: 'COUPON_NOT_FOUND' } });

      this.validateCoupon({ ...row.toJSON(), ...dto } as CreateSalesCouponDto);
      if (dto.location_master_id) await this.assertLocation(auth.businessId, dto.location_master_id, transaction);
      if (dto.coupon_code && dto.coupon_code !== row.coupon_code) {
        const [{ n }] = await this.sequelize.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM salesmgmt.sales_register WHERE business_id = $1 AND sales_coupon_id = $2`,
          { bind: [auth.businessId, id], type: QueryTypes.SELECT, transaction },
        );

        if (n) throw new ConflictException({ message: 'A coupon already used on bills cannot be renamed', details: { code: 'COUPON_IN_USE', field: 'coupon_code' } });
      }

      await row.update({ ...dto, updated_by: auth.actorId }, { transaction });
    });

    return this.getCoupon(auth.businessId, id);
  }

  // ------------------------------------------------------------------ billing

  /** Schemes live at this location and moment, for this customer tier, with their targets. */
  async liveRules(businessId: string, locationId: string, at: PricingMoment, customerTier: string | null, transaction?: Transaction): Promise<SchemeRule[]> {
    const rows = await this.sequelize.query<SchemeRule & { targets: (SchemeTarget & { applies_to: string })[] | null }>(
      `SELECT s.id, s.scheme_name, s.scheme_label, s.scheme_type, s.benefit_type, s.benefit_value, s.buy_qty, s.get_qty, s.max_discount, s.min_bill_amount, s.priority,
              (SELECT json_agg(json_build_object('target_type', t.target_type, 'target_id', t.target_id, 'applies_to', t.applies_to))
                 FROM salesmgmt.sales_scheme_target t WHERE t.business_id = s.business_id AND t.sales_scheme_id = s.id) AS targets
         FROM salesmgmt.sales_scheme s
        WHERE s.business_id = $1 AND s.is_active
          AND s.valid_from <= $3::date AND (s.valid_to IS NULL OR s.valid_to >= $3::date)
          AND (s.location_master_id IS NULL OR s.location_master_id = $2)
          AND (s.days_of_week IS NULL OR $4::smallint = ANY (s.days_of_week))
          AND (s.time_from IS NULL OR s.time_from <= $5::time) AND (s.time_to IS NULL OR s.time_to >= $5::time)
          AND (s.customer_tier IS NULL OR lower(s.customer_tier) = lower($6))`,
      { bind: [businessId, locationId, at.date, at.isoDow, at.time, customerTier ?? ''], type: QueryTypes.SELECT, transaction },
    );

    return rows.map(({ targets, ...r }) => ({
      ...r,
      buy: (targets ?? []).filter((t) => t.applies_to === 'buy').map(({ target_type, target_id }) => ({ target_type, target_id })),
      get: (targets ?? []).filter((t) => t.applies_to === 'get').map(({ target_type, target_id }) => ({ target_type, target_id })),
    }));
  }

  /**
   * The coupon typed at the counter, checked for validity, location, customer and usage limits.
   * With `lock`, the coupon row is locked so two counters cannot both take its last use.
   */
  async couponForBill(
    businessId: string,
    code: string,
    o: { locationId: string; date: string; customerId: string | null; lock: boolean },
    transaction: Transaction,
  ): Promise<CouponRule & { id: string }> {
    const fail = (message: string, reason: string): never => {
      throw new BadRequestException({ message: `Coupon ${code.toUpperCase()}: ${message}`, details: { code: 'COUPON_INVALID', reason } });
    };
    const [c] = await this.sequelize.query<CouponRule & { valid_from: string; valid_to: string | null; usage_limit: number | null; per_customer_limit: number | null; requires_customer: boolean; location_master_id: string | null; is_active: boolean }>(
      `SELECT * FROM salesmgmt.sales_coupon WHERE business_id = $1 AND coupon_code = $2 ${o.lock ? 'FOR UPDATE' : ''}`,
      { bind: [businessId, code.trim().toUpperCase()], type: QueryTypes.SELECT, transaction },
    );

    if (!c) return fail('not found', 'NOT_FOUND');
    if (!c.is_active) fail('is inactive', 'INACTIVE');
    if (c.valid_from > o.date) fail(`valid from ${c.valid_from}`, 'NOT_STARTED');
    if (c.valid_to && c.valid_to < o.date) fail(`expired on ${c.valid_to}`, 'EXPIRED');
    if (c.location_master_id && c.location_master_id !== o.locationId) fail('not valid at this location', 'LOCATION');
    if (c.requires_customer && !o.customerId) fail('select the customer first', 'CUSTOMER_REQUIRED');

    if (c.usage_limit || (c.per_customer_limit && o.customerId)) {
      const [use] = await this.sequelize.query<{ total: number; mine: number }>(
        `SELECT count(*)::int AS total, count(*) FILTER (WHERE customer_master_id = $3)::int AS mine
           FROM salesmgmt.sales_register WHERE business_id = $1 AND sales_coupon_id = $2 AND status = 'posted'`,
        { bind: [businessId, c.id, o.customerId], type: QueryTypes.SELECT, transaction },
      );

      if (c.usage_limit && use.total >= c.usage_limit) fail('has been fully used', 'USAGE_LIMIT');
      if (c.per_customer_limit && o.customerId && use.mine >= c.per_customer_limit) fail('already used by this customer', 'CUSTOMER_LIMIT');
    }

    return c;
  }

  // ------------------------------------------------------------------ internals

  private validateScheme(s: Partial<CreateSalesSchemeDto> & { benefit_value?: string }, targets: { applies_to?: string }[]) {
    const type = s.scheme_type!;
    const benefit = s.benefit_type!;

    if (!SCHEME_BENEFITS[type]?.includes(benefit)) bad(`${type} schemes take ${SCHEME_BENEFITS[type].join(' / ')}`, 'SCHEME_INVALID', 'benefit_type');
    if (benefit !== 'free' && D(s.benefit_value).lte(0)) bad('benefit_value must be greater than zero', 'SCHEME_INVALID', 'benefit_value');
    if (benefit === 'percent_off' && D(s.benefit_value).gt(100)) bad('percent_off cannot exceed 100', 'SCHEME_INVALID', 'benefit_value');
    if ((type === 'multi_buy' || type === 'buy_x_get_y') && D(s.buy_qty).lte(0)) bad(`${type} needs buy_qty`, 'SCHEME_INVALID', 'buy_qty');
    if (type === 'buy_x_get_y' && D(s.get_qty).lte(0)) bad('buy_x_get_y needs get_qty', 'SCHEME_INVALID', 'get_qty');
    if (type !== 'buy_x_get_y' && targets.some((t) => t.applies_to === 'get')) bad("'get' targets are only for buy_x_get_y", 'SCHEME_INVALID', 'targets');
    if (s.valid_to && s.valid_from && s.valid_to < s.valid_from) bad('valid_to is before valid_from', 'SCHEME_INVALID', 'valid_to');
    if (s.time_from && s.time_to && s.time_to < s.time_from) bad('time_to is before time_from', 'SCHEME_INVALID', 'time_to');
  }

  private validateCoupon(c: CreateSalesCouponDto) {
    if (D(c.discount_value).lte(0)) bad('discount_value must be greater than zero', 'COUPON_INVALID', 'discount_value');
    if (c.discount_type === 'percent' && D(c.discount_value).gt(100)) bad('a percent coupon cannot exceed 100', 'COUPON_INVALID', 'discount_value');
    if (c.valid_to && c.valid_to < c.valid_from) bad('valid_to is before valid_from', 'COUPON_INVALID', 'valid_to');
  }

  private async assertTargets(businessId: string, targets: SchemeTargetDto[], transaction: Transaction) {
    for (const [i, t] of targets.entries()) {
      const [row] = await this.sequelize.query(`SELECT 1 FROM ${TARGET_TABLE[t.target_type]} WHERE business_id = $1 AND id = $2`, {
        bind: [businessId, t.target_id],
        type: QueryTypes.SELECT,
        transaction,
      });

      if (!row) bad(`targets[${i}]: ${t.target_type} not found`, 'SCHEME_TARGET_NOT_FOUND', 'targets');
    }
  }

  private async assertLocation(businessId: string, id: string, transaction: Transaction) {
    const [row] = await this.sequelize.query('SELECT 1 FROM mastercreations.location_master WHERE business_id = $1 AND id = $2', {
      bind: [businessId, id],
      type: QueryTypes.SELECT,
      transaction,
    });

    if (!row) bad('Location not found', 'LOCATION_NOT_FOUND', 'location_master_id');
  }

  private async replaceTargets(businessId: string, schemeId: string, targets: SchemeTargetDto[], transaction: Transaction) {
    await this.targets.destroy({ where: { business_id: businessId, sales_scheme_id: schemeId }, transaction });

    const unique = new Map(targets.map((t) => [`${t.applies_to ?? 'buy'}:${t.target_type}:${t.target_id}`, t]));

    if (unique.size) {
      await this.targets.bulkCreate(
        [...unique.values()].map((t) => ({ business_id: businessId, sales_scheme_id: schemeId, target_type: t.target_type, target_id: t.target_id, applies_to: t.applies_to ?? 'buy' })),
        { transaction },
      );
    }
  }
}
