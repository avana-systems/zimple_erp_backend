/** accounts.nature_of_group row. */
export interface INatureOfGroup {
  business_id: string;
  id: string;
  nog_code: number;
  nog_name: string;
  nog_symbol: string;
  nog_operator: string;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type INatureOfGroupCreation = Pick<INatureOfGroup, 'business_id' | 'nog_code' | 'nog_name'> &
  Partial<Omit<INatureOfGroup, 'business_id' | 'id' | 'nog_code' | 'nog_name' | 'version' | 'created_at' | 'updated_at'>>;
