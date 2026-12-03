/** inventorymgmt.item_brand row. */
export interface IItemBrand {
  business_id: string;
  id: string;
  item_brand_code: number;
  item_brand_name: string;
  company_id: string | null;
  item_brand_base_margin: string | null;
  about: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IItemBrandCreation = Pick<IItemBrand, 'business_id' | 'item_brand_code' | 'item_brand_name'> &
  Partial<Omit<IItemBrand, 'business_id' | 'id' | 'item_brand_code' | 'item_brand_name' | 'version' | 'created_at' | 'updated_at'>>;
