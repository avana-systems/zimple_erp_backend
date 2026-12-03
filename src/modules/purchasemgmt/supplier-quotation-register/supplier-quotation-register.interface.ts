/** purchasemgmt.supplier_quotation_register — suppliers' price quotes, compared side by side (SRD 4.14). */
export interface ISupplierQuotationRegister {
  business_id: string;
  id: string;
  supplier_quotation_register_code: number;
  quotation_no: string | null;
  quotation_date: string;
  valid_until: string | null;
  account_master_id: string;
  location_master_id: string;
  purchase_requisition_register_id: string | null;
  delivery_days: number | null;
  payment_terms: string | null;
  freight: string;
  remarks: string | null;
  status: string;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type ISupplierQuotationRegisterCreation = Partial<ISupplierQuotationRegister> & Pick<ISupplierQuotationRegister, 'business_id'>;

/** purchasemgmt.supplier_quotation_register_details — quoted lines. */
export interface ISupplierQuotationRegisterDetails {
  business_id: string;
  id: string;
  supplier_quotation_register_id: string;
  line_no: number;
  item_master_id: string;
  quoted_qty: string;
  rate: string;
  discount_pct: string;
  gst_rate: string;
  net_rate: string;
  mrp: string | null;
  is_selected: boolean;
  purchase_requisition_register_details_id: string | null;
  remarks: string | null;
  created_at: Date;
  updated_at: Date;
}

export type ISupplierQuotationRegisterDetailsCreation = Partial<ISupplierQuotationRegisterDetails> & Pick<ISupplierQuotationRegisterDetails, 'business_id'>;
