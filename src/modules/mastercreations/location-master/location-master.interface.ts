/** mastercreations.location_master row — a store, warehouse or office (client LocationMaster). */
export interface ILocationMaster {
  business_id: string;
  id: string;
  location_master_code: number;
  location_name: string;
  location_type_id: string;
  legal_entity_master_id: string;
  gst_registration_id: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  address: string | null;
  city: string | null;
  pin: string | null;
  district: string | null;
  state_code: string;
  country: string;
  negative_stock_policy: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type ILocationMasterCreation = Pick<
  ILocationMaster,
  'business_id' | 'location_master_code' | 'location_name' | 'location_type_id' | 'legal_entity_master_id' | 'state_code'
> &
  Partial<Omit<ILocationMaster, 'business_id' | 'id' | 'version' | 'created_at' | 'updated_at'>>;

export const NEGATIVE_STOCK_POLICIES = ['block', 'warn', 'allow'] as const;
