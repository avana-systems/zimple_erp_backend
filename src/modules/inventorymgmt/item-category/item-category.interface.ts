/** inventorymgmt.item_category row. */
export interface IItemCategory {
  business_id: string;
  id: string;
  item_category_code: number;
  item_category_name: string;
  about: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IItemCategoryCreation = Pick<IItemCategory, 'business_id' | 'item_category_code' | 'item_category_name'> &
  Partial<Omit<IItemCategory, 'business_id' | 'id' | 'item_category_code' | 'item_category_name' | 'version' | 'created_at' | 'updated_at'>>;
