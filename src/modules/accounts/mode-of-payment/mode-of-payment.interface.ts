/** accounts.mode_of_payment row. */
export interface IModeOfPayment {
  business_id: string;
  id: string;
  mop_code: number;
  mop_name: string;
  mop_type: string;
  mop_account_id: string | null;
  mop_commission_rate: string | null;
  mop_upi_vpa: string | null;
  mop_upi_payee_name: string | null;
  mop_bank_name: string | null;
  mop_bank_account_name: string | null;
  mop_bank_account_no: string | null;
  mop_bank_ifsc: string | null;
  mop_bank_branch: string | null;
  mop_print_on_documents: boolean;
  mop_commission_ledger_id: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IModeOfPaymentCreation = Pick<IModeOfPayment, 'business_id' | 'mop_code' | 'mop_name'> &
  Partial<Omit<IModeOfPayment, 'business_id' | 'id' | 'mop_code' | 'mop_name' | 'version' | 'created_at' | 'updated_at'>>;
