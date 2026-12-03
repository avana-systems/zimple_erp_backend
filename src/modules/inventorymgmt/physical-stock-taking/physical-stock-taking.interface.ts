import { DocumentStatus } from '../../../common/utils/document-status.util';

/** inventorymgmt.physical_stock_taking — a stock count session at a location (client PhysicalStockTaking). */
export interface IPhysicalStockTaking {
  business_id: string;
  id: string;
  physical_stock_taking_code: number;
  location_master_id: string;
  count_date: string;
  remarks: string | null;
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

export type IPhysicalStockTakingCreation = Pick<IPhysicalStockTaking, 'business_id' | 'physical_stock_taking_code' | 'location_master_id' | 'count_date'> &
  Partial<Pick<IPhysicalStockTaking, 'remarks' | 'created_by'>>;

/** inventorymgmt.physical_stock_taking_details — counted quantity of one lot. */
export interface IPhysicalStockTakingDetail {
  business_id: string;
  id: string;
  physical_stock_taking_id: string;
  item_master_id: string;
  item_child_barcode_id: string;
  item_child_barcode: string;
  /** Register quantity when the line was counted; refreshed at posting. */
  system_qty: string | null;
  /** Counted quantity. */
  item_child_qty: string;
  variance_qty: string | null;
  item_child_purchase_rate: string | null;
  item_child_mrp: string | null;
  created_at: Date;
  updated_at: Date;
}

export type IPhysicalStockTakingDetailCreation = Omit<IPhysicalStockTakingDetail, 'id' | 'created_at' | 'updated_at'>;
