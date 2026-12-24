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

export const LOCATION_TAGS = ['HQ', 'MFG', 'POS', 'WH', 'OFC'] as const;
export type LocationTag = (typeof LOCATION_TAGS)[number];

/**
 * Badge on the branch list (HQ / WH / POS / MFG), derived from what the type permits since types carry no short
 * code: production → MFG, sale → POS, stock → WH, a "Head Office" type → HQ, any other office → OFC.
 */
export function locationTag(type: Pick<ILocationType, 'location_type_name' | 'is_sale_permitted' | 'is_stock_permitted' | 'is_production_permitted'>): LocationTag {
  if (type.is_production_permitted) return 'MFG';
  if (type.is_sale_permitted) return 'POS';
  if (type.is_stock_permitted) return 'WH';

  return /head/i.test(type.location_type_name) ? 'HQ' : 'OFC';
}

export type ILocationTypeCreation = Pick<ILocationType, 'business_id' | 'location_type_code' | 'location_type_name'> &
  Partial<Omit<ILocationType, 'business_id' | 'id' | 'location_type_code' | 'location_type_name' | 'version' | 'created_at' | 'updated_at'>>;
