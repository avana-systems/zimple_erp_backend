export const LOYALTY_ENTRY_TYPES = ['earn', 'redeem', 'reverse_earn', 'reverse_redeem', 'adjust'] as const;
export type LoyaltyEntryType = (typeof LOYALTY_ENTRY_TYPES)[number];

/** customermgmt.loyalty_setting row — one per business. */
export interface ILoyaltySetting {
  business_id: string;
  id: string;
  is_enabled: boolean;
  points_per_100: string;
  point_value: string;
  birthday_multiplier: string;
  min_redeem_points: number;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type ILoyaltySettingCreation = Pick<ILoyaltySetting, 'business_id'> & Partial<ILoyaltySetting>;

/** customermgmt.customer_loyalty_ledger row — append-only. */
export interface ICustomerLoyaltyLedger {
  business_id: string;
  id: string;
  customer_master_id: string;
  entry_type: LoyaltyEntryType;
  points: number;
  balance_after: number;
  amount: string | null;
  sales_register_id: string | null;
  sales_return_register_id: string | null;
  note: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
}

export type ICustomerLoyaltyLedgerCreation = Omit<ICustomerLoyaltyLedger, 'id' | 'created_at' | 'updated_at' | 'updated_by'> & { id?: string };

/** A redemption checked at billing, applied once the bill exists. */
export interface LoyaltyRedemption {
  customerId: string;
  points: number;
  amount: string;
}
