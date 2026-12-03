/** inventorymgmt.stock_reservation — quantity promised to sales orders; available = on hand − reserved (SRD 5.34). */
export interface IStockReservation {
  business_id: string;
  id: string;
  location_master_id: string;
  item_master_id: string;
  item_child_barcode_id: string | null;
  reserved_qty: string;
  fulfilled_qty: string;
  source_doc_type: string;
  source_doc_id: string;
  source_line_id: string | null;
  status: string;
  expires_at: Date | null;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export type IStockReservationCreation = Partial<IStockReservation> & Pick<IStockReservation, 'business_id'>;
