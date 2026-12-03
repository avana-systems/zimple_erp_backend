/** inventorymgmt.item_serial — serial numbers of serial-tracked items and where each unit is (SRD 5.31). */
export interface IItemSerial {
  business_id: string;
  id: string;
  item_master_id: string;
  item_child_barcode_id: string;
  serial_no: string;
  location_master_id: string | null;
  status: string;
  in_source_doc_type: string | null;
  in_source_doc_id: string | null;
  out_source_doc_type: string | null;
  out_source_doc_id: string | null;
  warranty_until: string | null;
  created_at: Date;
  updated_at: Date;
}

export type IItemSerialCreation = Partial<IItemSerial> & Pick<IItemSerial, 'business_id'>;
