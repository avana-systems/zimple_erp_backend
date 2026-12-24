/** salesmgmt.sales_return_register — customer returns against a bill (client SalesReturnRegister). */
export interface ISalesReturnRegister {
  business_id: string;
  id: string;
  sales_return_register_code: number;
  location_master_id: string;
  counter_master_id: string | null;
  cashier_shift_id: string | null;
  financial_year_id: string;
  financial_year: string;
  sales_return_type_id: string;
  sales_register_id: string | null;
  bill_num: string | null;
  return_bill_num: string;
  customer_master_id: string | null;
  sale_return_date_time: Date;
  business_date: string;
  is_inter_state: boolean;
  place_of_supply: string | null;
  taxable_amount: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  cess_amount: string;
  round_off: string;
  total_amount: string;
  refund_method: string;
  mop_id: string | null;
  mop_acc_id: string | null;
  refunded_amount: string;
  credit_note_id: string | null;
  einvoice_status: string;
  irn: string | null;
  irn_ack_no: string | null;
  irn_ack_date: Date | null;
  signed_qr_code: string | null;
  irn_cancelled_at: Date | null;
  irn_cancel_reason: string | null;
  comments: string | null;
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

export type ISalesReturnRegisterCreation = Partial<ISalesReturnRegister> & Pick<ISalesReturnRegister, 'business_id'>;

/** salesmgmt.sales_return_register_details — returned lines (client SalesReturnRegisterDetails). */
export interface ISalesReturnRegisterDetails {
  business_id: string;
  id: string;
  sales_return_register_id: string;
  line_no: number;
  item_master_id: string;
  item_barcode: string | null;
  item_child_barcode_id: string | null;
  item_child_barcode: string | null;
  item_mrp: string | null;
  item_pur_rate: string | null;
  item_sale_rate: string;
  item_qty: string | null;
  discount_pct: string;
  discount_amount: string;
  item_tax_master_id: string | null;
  item_gst_rate: string;
  cess_rate: string;
  taxable_value: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  cess_amount: string;
  item_row_total: string;
  sales_register_details_id: string | null;
  restock: boolean;
  return_reason: string | null;
  created_at: Date;
  updated_at: Date;
}

export type ISalesReturnRegisterDetailsCreation = Partial<ISalesReturnRegisterDetails> & Pick<ISalesReturnRegisterDetails, 'business_id'>;

/** salesmgmt.sales_return_register_mop — refunds paid out (client SalesReturnRegisterMOP); the refund register (SRD 3.06). */
export interface ISalesReturnRegisterMop {
  business_id: string;
  id: string;
  sales_return_register_id: string;
  mode_of_payment_id: string | null;
  mop_account_id: string | null;
  mop_id_amount: string;
  mop_amount_reference_no: string | null;
  is_redeemed: boolean;
  cashier_shift_id: string | null;
  created_at: Date;
  created_by: string | null;
}

export type ISalesReturnRegisterMopCreation = Partial<ISalesReturnRegisterMop> & Pick<ISalesReturnRegisterMop, 'business_id'>;
