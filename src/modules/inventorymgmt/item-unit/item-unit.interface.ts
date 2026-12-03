/** inventorymgmt.item_unit row. */
export interface IItemUnit {
  business_id: string;
  id: string;
  item_unit_code: number;
  item_unit_name: string;
  item_unit_uqc_code: string | null;
  item_unit_quantity_type: string | null;
  item_unit_decimals: number | null;
  about: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IItemUnitCreation = Pick<IItemUnit, 'business_id' | 'item_unit_code' | 'item_unit_name'> &
  Partial<Omit<IItemUnit, 'business_id' | 'id' | 'item_unit_code' | 'item_unit_name' | 'version' | 'created_at' | 'updated_at'>>;
