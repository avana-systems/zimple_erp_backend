/** inventorymgmt.stock_quarantine — damaged / quarantined stock held out of sellable stock until released or written off (SRD 5.33). */
export interface IStockQuarantine {
  business_id: string;
  id: string;
  stock_quarantine_code: number;
  location_master_id: string;
  item_master_id: string;
  item_child_barcode_id: string;
  item_qty: string;
  released_qty: string;
  written_off_qty: string;
  reason: string;
  source_doc_type: string | null;
  source_doc_id: string | null;
  status: string;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type IStockQuarantineCreation = Partial<IStockQuarantine> & Pick<IStockQuarantine, 'business_id'>;
