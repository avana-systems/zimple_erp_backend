/** Key of the seeded account group that holds suppliers. */
export const SUPPLIER_GROUP_KEY = 'sundry_creditors';
/** Key of the seeded account group that holds customer credit ledgers. */
export const CUSTOMER_GROUP_KEY = 'sundry_debtors';

/** accounts.accounts_master row (client AccountsMaster). */
export interface IAccountsMaster {
  business_id: string;
  id: string;
  accounts_master_code: number;
  acc_name: string;
  accounts_group_id: string;
  acc_bill_wise: boolean;
  acc_cred_period: number;
  acc_cred_limit: string | null;
  acc_add1: string | null;
  acc_add2: string | null;
  acc_city: string | null;
  acc_pincode: string | null;
  acc_state_code: string | null;
  acc_gstin: string | null;
  acc_pan: string | null;
  acc_supplier_tier: string | null;
  acc_mob: string | null;
  acc_phone: string | null;
  acc_email: string | null;
  acc_opp_bal: string;
  acc_opp_bal_type: 'Dr' | 'Cr';
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IAccountsMasterCreation = Pick<IAccountsMaster, 'business_id' | 'accounts_master_code' | 'acc_name' | 'accounts_group_id'> &
  Partial<Omit<IAccountsMaster, 'business_id' | 'id' | 'accounts_master_code' | 'acc_name' | 'accounts_group_id' | 'version' | 'created_at' | 'updated_at'>>;
