/** purchasemgmt.supplier_payment — payments made to suppliers, allocated to invoices. */
export interface ISupplierPayment {
  business_id: string;
  id: string;
  supplier_payment_code: number;
  payment_no: string;
  payment_date: string;
  account_master_id: string;
  location_master_id: string | null;
  financial_year_id: string;
  financial_year: string;
  amount: string;
  mode_of_payment_id: string | null;
  reference_no: string | null;
  remarks: string | null;
  status: string;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type ISupplierPaymentCreation = Partial<ISupplierPayment> & Pick<ISupplierPayment, 'business_id'>;

/** purchasemgmt.supplier_payment_allocation — part of a payment settled against an invoice. */
export interface ISupplierPaymentAllocation {
  business_id: string;
  id: string;
  supplier_payment_id: string;
  purchase_invoice_register_id: string;
  amount: string;
  created_at: Date;
  updated_at: Date;
}

export type ISupplierPaymentAllocationCreation = Partial<ISupplierPaymentAllocation> & Pick<ISupplierPaymentAllocation, 'business_id'>;
