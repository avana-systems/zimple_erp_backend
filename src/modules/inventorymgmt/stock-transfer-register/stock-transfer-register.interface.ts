/** inventorymgmt.stock_transfer_register — stock moved between locations: dispatch, then receipt (SRD 5.19-5.21). */
export interface IStockTransferRegister {
  business_id: string;
  id: string;
  stock_transfer_register_code: number;
  transfer_no: string;
  transfer_date: string;
  from_location_master_id: string;
  to_location_master_id: string;
  financial_year_id: string;
  financial_year: string;
  total_value: string;
  remarks: string | null;
  status: string;
  dispatched_at: Date | null;
  dispatched_by: string | null;
  received_at: Date | null;
  received_by: string | null;
  received_date: string | null;
  receipt_remarks: string | null;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type IStockTransferRegisterCreation = Partial<IStockTransferRegister> & Pick<IStockTransferRegister, 'business_id'>;

/** inventorymgmt.stock_transfer_register_details — lots sent and received. */
export interface IStockTransferRegisterDetails {
  business_id: string;
  id: string;
  stock_transfer_register_id: string;
  line_no: number;
  item_master_id: string;
  item_child_barcode_id: string | null;
  item_child_barcode: string | null;
  item_qty: string;
  received_qty: string | null;
  shortage_qty: string | null;
  unit_cost: string | null;
  created_at: Date;
  updated_at: Date;
}

export type IStockTransferRegisterDetailsCreation = Partial<IStockTransferRegisterDetails> & Pick<IStockTransferRegisterDetails, 'business_id'>;
