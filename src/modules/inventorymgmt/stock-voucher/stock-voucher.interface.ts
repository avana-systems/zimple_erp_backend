/** inventorymgmt.stock_voucher — consumption, wastage, theft/shortage, material issue and receipt vouchers (SRD 5.25-5.28). */
export interface IStockVoucher {
  business_id: string;
  id: string;
  stock_voucher_code: number;
  voucher_type: string;
  voucher_no: string;
  voucher_date: string;
  location_master_id: string;
  financial_year_id: string;
  financial_year: string;
  issued_to: string | null;
  reason: string | null;
  total_value: string;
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

export type IStockVoucherCreation = Partial<IStockVoucher> & Pick<IStockVoucher, 'business_id'>;

/** inventorymgmt.stock_voucher_details — voucher lines (lots out, or new lots in for receipts). */
export interface IStockVoucherDetails {
  business_id: string;
  id: string;
  stock_voucher_id: string;
  line_no: number;
  item_master_id: string;
  item_child_barcode_id: string | null;
  item_child_barcode: string | null;
  item_qty: string;
  unit_cost: string | null;
  line_value: string;
  item_pur_rate: string | null;
  item_mrp: string | null;
  item_sale_rate: string | null;
  batch_no: string | null;
  expiry_date: string | null;
  remarks: string | null;
  created_at: Date;
  updated_at: Date;
}

export type IStockVoucherDetailsCreation = Partial<IStockVoucherDetails> & Pick<IStockVoucherDetails, 'business_id'>;
