/** customermgmt.customer_master — customers (client CustomerMaster); credit customers get a ledger under Sundry Debtors. */
export interface ICustomerMaster {
  business_id: string;
  id: string;
  customer_master_code: number;
  customer_name: string;
  customer_account_id: string | null;
  customer_phone: string | null;
  customer_whatsapp: string | null;
  customer_add1: string | null;
  customer_add2: string | null;
  customer_city: string | null;
  customer_pincode: string | null;
  customer_state_code: string | null;
  customer_gstin: string | null;
  customer_glos_lat: string | null;
  customer_glos_lang: string | null;
  customer_email: string | null;
  customer_type: string;
  customer_allow_credit: boolean;
  customer_credit_limit: string | null;
  customer_credit_days: number;
  customer_birthdate: string | null;
  customer_anniversary: string | null;
  customer_location_id: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type ICustomerMasterCreation = Partial<ICustomerMaster> & Pick<ICustomerMaster, 'business_id'>;
