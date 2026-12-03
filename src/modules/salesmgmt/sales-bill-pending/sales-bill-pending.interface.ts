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
  item_gst: string;
  item_row_total: string;
  employee_master_id: string | null;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export type ISalesBillPendingCreation = Partial<ISalesBillPending> & Pick<ISalesBillPending, 'business_id'>;
