/** inventorymgmt.item_hsn row. */
export interface IItemHsn {
  business_id: string;
  id: string;
  item_hsn_code: number;
  item_hsn: string;
  item_hsn_desc: string | null;
  item_hsn_type: string | null;
  item_tax_master_id: string | null;
  about: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IItemHsnCreation = Pick<IItemHsn, 'business_id' | 'item_hsn_code' | 'item_hsn'> &
  Partial<Omit<IItemHsn, 'business_id' | 'id' | 'item_hsn_code' | 'item_hsn' | 'version' | 'created_at' | 'updated_at'>>;
