import { DocumentStatus } from '../../../common/utils/document-status.util';

/** inventorymgmt.stock_manipulation row — a damage / expiry / loss / found-stock adjustment of one lot (client StockManipulation). */
export interface IStockManipulation {
  business_id: string;
  id: string;
  stock_manipulation_code: number;
  location_master_id: string;
  stock_manipulation_type_id: string;
  item_master_id: string;
  item_child_barcode_id: string;
  child_barcode: string;
  /** Always positive; the type's operator (+/-) gives the direction. */
  item_qty: string;
  item_pur_rate: string;
  item_mrp: string | null;
  item_sale_rate: string | null;
  stock_manipulation_comments: string | null;
  stock_manipulation_date: string;
  status: DocumentStatus;
  posted_at: Date | null;
  posted_by: string | null;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IStockManipulationCreation = Omit<IStockManipulation, 'version' | 'created_at' | 'updated_at' | 'updated_by' | 'cancelled_at' | 'cancelled_by' | 'cancel_reason'> &
  Partial<Pick<IStockManipulation, 'updated_by'>>;
