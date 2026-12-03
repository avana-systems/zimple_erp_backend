/** mastercreations.location_type row (client LocationType). */
export interface ILocationType {
  business_id: string;
  id: string;
  location_type_code: number;
  location_type_name: string;
  purpose: string | null;
  is_sale_permitted: boolean;
  is_purchase_permitted: boolean;
  is_stock_permitted: boolean;
  is_production_permitted: boolean;
  employee_limit: number | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type ILocationTypeCreation = Pick<ILocationType, 'business_id' | 'location_type_code' | 'location_type_name'> &
  Partial<Omit<ILocationType, 'business_id' | 'id' | 'location_type_code' | 'location_type_name' | 'version' | 'created_at' | 'updated_at'>>;
