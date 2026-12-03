/** inventorymgmt.item_type row. */
export interface IItemType {
  business_id: string;
  id: string;
  item_type_code: number;
  item_type_name: string;
  item_type_symbol: string | null;
  is_stock_tracked: boolean | null;
  about: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IItemTypeCreation = Pick<IItemType, 'business_id' | 'item_type_code' | 'item_type_name'> &
  Partial<Omit<IItemType, 'business_id' | 'id' | 'item_type_code' | 'item_type_name' | 'version' | 'created_at' | 'updated_at'>>;
