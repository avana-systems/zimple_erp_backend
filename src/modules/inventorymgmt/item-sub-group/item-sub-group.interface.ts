/** inventorymgmt.item_sub_group row. */
export interface IItemSubGroup {
  business_id: string;
  id: string;
  item_sub_group_code: number;
  item_sub_group_name: string;
  item_group_id: string;
  about: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IItemSubGroupCreation = Pick<IItemSubGroup, 'business_id' | 'item_sub_group_code' | 'item_sub_group_name'> &
  Partial<Omit<IItemSubGroup, 'business_id' | 'id' | 'item_sub_group_code' | 'item_sub_group_name' | 'version' | 'created_at' | 'updated_at'>>;
