/** Header fields of a held cart, in POS bill (CreateSalesBillDto) names. */
export interface HeldBillHeader {
  coupon_code?: string;
  other_discounts?: string;
  other_charges?: string;
  customer_name?: string;
  customer_phone?: string;
  customer_gstin?: string;
  billing_address?: string;
  shipping_address?: string;
  sales_type_id?: string;
  sales_agent_master_id?: string;
  apply_schemes?: boolean;
  comments?: string;
}

/** salesmgmt.sales_bill_pending — held / parked POS bills, one row per line, grouped by pending_bill_ref (client SalesBillPending). */
export interface ISalesBillPending {
  business_id: string;
  id: string;
  pending_bill_ref: string;
  pending_bill_name: string | null;
  location_master_id: string;
  counter_master_id: string | null;
  customer_master_id: string | null;
  line_no: number;
  item_master_id: string;
  item_barcode: string | null;
  item_child_barcode_id: string | null;
  item_child_barcode: string | null;
  item_name: string;
  item_mrp: string | null;
  item_pur_rate: string | null;
  item_sale_rate: string | null;
  item_qty: string;
  item_discount_pct: string;
  item_gst: string | null;
  item_row_total: string;
  item_discount_amount: string | null;
  item_tax_master_id: string | null;
  item_serial_numbers: string[] | null;
  /** Cart header kept with the hold (coupon, bill discount, walk-in name / phone, B2B GSTIN, agent…). */
  pending_bill_header: HeldBillHeader;
  employee_master_id: string | null;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export type ISalesBillPendingCreation = Partial<ISalesBillPending> & Pick<ISalesBillPending, 'business_id'>;
