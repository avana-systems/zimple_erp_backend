/** salesmgmt.sales_register — POS / sales bill (client SalesRegister). Posted on save; void = cancel with stock reversal. */
export interface ISalesRegister {
  business_id: string;
  id: string;
  sales_register_code: number;
  location_master_id: string;
  counter_master_id: string | null;
  cashier_shift_id: string | null;
  financial_year_id: string;
  financial_year: string;
  sales_type_id: string;
  bill_num: string;
  customer_master_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  customer_gstin: string | null;
  place_of_supply: string | null;
  is_inter_state: boolean;
  sale_date_time: Date;
  business_date: string;
  sales_agent_master_id: string | null;
  price_includes_tax: boolean;
  bill_total: string;
  discount_total: string;
  taxable_amount: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  cess_amount: string;
  other_charges: string;
  other_discounts: string;
  round_off: string;
  total_amount: string;
  paid_amount: string;
  balance_due: string;
  change_returned: string;
  payment_status: string;
  is_sales_life_cycle_complete: boolean;
  source_doc_type: string | null;
  source_doc_id: string | null;
  stock_posted: boolean;
  client_bill_uuid: string | null;
  offline_created_at: Date | null;
  sync_flagged: boolean;
  reprint_count: number;
  last_printed_at: Date | null;
  comments: string | null;
  customer_state_code: string | null;
  billing_address: string | null;
  shipping_address: string | null;
  scheme_discount_total: string;
  coupon_discount: string;
  sales_coupon_id: string | null;
  coupon_code: string | null;
  einvoice_status: string;
  irn: string | null;
  irn_ack_no: string | null;
  irn_ack_date: Date | null;
  signed_qr_code: string | null;
  eway_bill_no: string | null;
  eway_bill_date: Date | null;
  irn_cancelled_at: Date | null;
  irn_cancel_reason: string | null;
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

export type ISalesRegisterCreation = Partial<ISalesRegister> & Pick<ISalesRegister, 'business_id'>;

/** salesmgmt.sales_register_details — bill lines, one per lot (client SalesRegisterDetails). */
export interface ISalesRegisterDetails {
  business_id: string;
  id: string;
  sales_register_id: string;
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
  discount_override_by: string | null;
  source_line_id: string | null;
  scheme_discount_amount: string;
  sales_scheme_id: string | null;
  scheme_label: string | null;
  bill_discount_amount: string;
  created_at: Date;
  updated_at: Date;
}

export type ISalesRegisterDetailsCreation = Partial<ISalesRegisterDetails> & Pick<ISalesRegisterDetails, 'business_id'>;

/** salesmgmt.sales_register_mop — payments against a bill, incl. split and later collections (client SalesRegisterMOP). */
export interface ISalesRegisterMop {
  business_id: string;
  id: string;
  sales_register_id: string;
  mode_of_payment_id: string;
  mop_account_id: string | null;
  mop_id_amount: string;
  mop_amount_reference_no: string | null;
  credit_note_id: string | null;
  cashier_shift_id: string | null;
  is_collection: boolean;
  created_at: Date;
  created_by: string | null;
}

export type ISalesRegisterMopCreation = Partial<ISalesRegisterMop> & Pick<ISalesRegisterMop, 'business_id'>;

/** salesmgmt.sales_register_status_control — order lifecycle of a bill: received, packed, dispatched, delivered, paid (client SalesRegisterSatusControl). */
export interface ISalesRegisterStatusControl {
  business_id: string;
  id: string;
  status_control_code: number;
  sales_register_id: string;
  is_order_received: boolean;
  is_order_received_timestamp: Date | null;
  is_order_packed: boolean;
  is_order_packed_timestamp: Date | null;
  is_order_dispatched: boolean;
  is_order_dispatched_timestamp: Date | null;
  customer_otp: string | null;
  is_order_delivered: boolean;
  is_order_delivered_timestamp: Date | null;
  customer_signature_url: string | null;
  is_payment_complete: boolean;
  is_payment_complete_timestamp: Date | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type ISalesRegisterStatusControlCreation = Partial<ISalesRegisterStatusControl> & Pick<ISalesRegisterStatusControl, 'business_id'>;
