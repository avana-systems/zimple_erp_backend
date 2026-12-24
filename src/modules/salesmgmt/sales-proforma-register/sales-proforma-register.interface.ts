/** salesmgmt.sales_proforma_register — Proforma invoices — advance billing documents, no stock or tax liability. */
export interface ISalesProformaRegister {
  business_id: string;
  id: string;
  sales_proforma_register_code: number;
  location_master_id: string;
  financial_year_id: string;
  financial_year: string;
  proforma_num: string;
  proforma_date: string;
  customer_master_id: string | null;
  customer_name: string | null;
  customer_gstin: string | null;
  place_of_supply: string | null;
  is_inter_state: boolean;
  price_includes_tax: boolean;
  sales_agent_master_id: string | null;
  valid_until: string | null;
  /** "Advance 50%": share of the total asked as advance; null = the full total. */
  advance_request_pct: string | null;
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
  source_doc_type: string | null;
  source_doc_id: string | null;
  converted_doc_type: string | null;
  converted_doc_id: string | null;
  stock_posted: boolean;
  comments: string | null;
  status: string;
  posted_at: Date | null;
  posted_by: string | null;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type ISalesProformaRegisterCreation = Partial<ISalesProformaRegister> & Pick<ISalesProformaRegister, 'business_id'>;

/** salesmgmt.sales_proforma_register_details — lines of sales_proforma_register. */
export interface ISalesProformaRegisterDetails {
  business_id: string;
  id: string;
  sales_proforma_register_id: string;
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
  source_line_id: string | null;
  created_at: Date;
  updated_at: Date;
}

export type ISalesProformaRegisterDetailsCreation = Partial<ISalesProformaRegisterDetails> & Pick<ISalesProformaRegisterDetails, 'business_id'>;
