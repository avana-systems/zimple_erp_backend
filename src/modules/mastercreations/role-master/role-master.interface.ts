/** mastercreations.role_master row. Numeric limits come back from `pg` as exact decimal strings. */
export interface IRoleMaster {
  business_id: string;
  id: string;
  role_master_code: number;
  role_name: string;
  is_system: boolean;
  max_line_discount_pct: string | null;
  max_bill_discount_pct: string | null;
  max_refund_amount: string | null;
  max_cash_payout: string | null;
  can_override_price: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IRoleMasterCreation = Pick<IRoleMaster, 'business_id' | 'role_master_code' | 'role_name'> &
  Partial<
    Pick<
      IRoleMaster,
      | 'is_system'
      | 'max_line_discount_pct'
      | 'max_bill_discount_pct'
      | 'max_refund_amount'
      | 'max_cash_payout'
      | 'can_override_price'
      | 'created_by'
    >
  >;

/** mastercreations.role_permission row. */
export interface IRolePermission {
  business_id: string;
  role_master_id: string;
  permission_code: string;
}

export interface RoleMasterWithPermissions extends IRoleMaster {
  permission_codes: string[];
}
