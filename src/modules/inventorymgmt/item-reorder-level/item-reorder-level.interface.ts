/** inventorymgmt.item_reorder_level — min / reorder / max quantity per item and location (drives reorder suggestions, SRD 4.12). */
export interface IItemReorderLevel {
  business_id: string;
  id: string;
  item_master_id: string;
  location_master_id: string;
  min_qty: string;
  reorder_qty: string;
  max_qty: string | null;
  preferred_supplier_id: string | null;
  lead_time_days: number;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type IItemReorderLevelCreation = Partial<IItemReorderLevel> & Pick<IItemReorderLevel, 'business_id'>;
