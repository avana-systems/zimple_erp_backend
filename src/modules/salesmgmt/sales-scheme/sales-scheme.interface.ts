export const SCHEME_TYPES = ['multi_buy', 'buy_x_get_y', 'item_discount', 'bill_discount'] as const;
export const SCHEME_BENEFIT_TYPES = ['fixed_price', 'amount_off', 'percent_off', 'free'] as const;
export const SCHEME_TARGET_TYPES = ['item', 'category', 'group', 'sub_group', 'brand'] as const;
export const COUPON_DISCOUNT_TYPES = ['percent', 'amount'] as const;

/** Which benefit types each scheme type accepts. */
export const SCHEME_BENEFITS: Record<(typeof SCHEME_TYPES)[number], readonly (typeof SCHEME_BENEFIT_TYPES)[number][]> = {
  multi_buy: ['fixed_price', 'amount_off', 'percent_off'],
  buy_x_get_y: ['free', 'percent_off'],
  item_discount: ['fixed_price', 'amount_off', 'percent_off'],
  bill_discount: ['amount_off', 'percent_off'],
};

/** salesmgmt.sales_scheme — automatic POS promotion. */
export interface ISalesScheme {
  business_id: string;
  id: string;
  sales_scheme_code: number;
  scheme_name: string;
  scheme_label: string | null;
  scheme_type: string;
  benefit_type: string;
  benefit_value: string;
  buy_qty: string | null;
  get_qty: string | null;
  max_discount: string | null;
  min_bill_amount: string | null;
  valid_from: string;
  valid_to: string | null;
  days_of_week: number[] | null;
  time_from: string | null;
  time_to: string | null;
  location_master_id: string | null;
  customer_tier: string | null;
  priority: number;
  is_active: boolean;
  about: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type ISalesSchemeCreation = Partial<ISalesScheme> & Pick<ISalesScheme, 'business_id'>;

/** salesmgmt.sales_scheme_target — items / categories / groups / brands a scheme covers. */
export interface ISalesSchemeTarget {
  business_id: string;
  id: string;
  sales_scheme_id: string;
  target_type: string;
  target_id: string;
  applies_to: string;
  created_at: Date;
}

export type ISalesSchemeTargetCreation = Partial<ISalesSchemeTarget> & Pick<ISalesSchemeTarget, 'business_id'>;

/** salesmgmt.sales_coupon — code typed at the counter. */
export interface ISalesCoupon {
  business_id: string;
  id: string;
  sales_coupon_code: number;
  coupon_code: string;
  coupon_name: string | null;
  discount_type: string;
  discount_value: string;
  max_discount: string | null;
  min_bill_amount: string | null;
  valid_from: string;
  valid_to: string | null;
  usage_limit: number | null;
  per_customer_limit: number | null;
  requires_customer: boolean;
  location_master_id: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type ISalesCouponCreation = Partial<ISalesCoupon> & Pick<ISalesCoupon, 'business_id'>;
