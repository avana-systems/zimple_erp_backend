import { DocumentStatus } from '../../../common/utils/document-status.util';

/** inventorymgmt.opening_stock row — one item lot brought into the books at a location (client OpeningStock). */
export interface IOpeningStock {
  business_id: string;
  id: string;
  opening_stock_code: number;
  financial_year_id: string;
  financial_year: string;
  location_master_id: string;
  item_master_id: string;
  /** Set when posted. */
  item_child_barcode_id: string | null;
  child_barcode: string | null;
  item_qty: string;
  item_pur_rate: string;
  item_mrp: string | null;
  item_sale_rate: string | null;
  batch_no: string | null;
  expiry_date: string | null;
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

export type IOpeningStockCreation = Pick<
  IOpeningStock,
  'business_id' | 'opening_stock_code' | 'financial_year_id' | 'financial_year' | 'location_master_id' | 'item_master_id' | 'item_qty' | 'item_pur_rate'
> &
  Partial<Pick<IOpeningStock, 'item_mrp' | 'item_sale_rate' | 'batch_no' | 'expiry_date' | 'created_by'>>;
