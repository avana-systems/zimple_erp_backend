import { TaxpayerDetails } from '../../external-lookup/external-lookup.interface';
import { LocationTag } from '../location-type/location-type.interface';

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

/** One branch of the Branch Creation & Edit list / detail. */
export interface BranchListRow
  extends Pick<
    ILocationMaster,
    | 'id'
    | 'location_master_code'
    | 'location_name'
    | 'location_type_id'
    | 'legal_entity_master_id'
    | 'gst_registration_id'
    | 'email'
    | 'phone'
    | 'whatsapp'
    | 'address'
    | 'city'
    | 'pin'
    | 'district'
    | 'state_code'
    | 'country'
    | 'negative_stock_policy'
    | 'is_active'
    | 'version'
    | 'created_at'
    | 'updated_at'
    | 'created_by'
    | 'updated_by'
  > {
  location_type_name: string;
  /** HQ / MFG / POS / WH / OFC badge. */
  location_tag: LocationTag;
  /** "Office • 400001" */
  list_subtitle: string;
  state_name: string | null;
  /** "Maharashtra (27)" */
  state_label: string;
  gstin: string | null;
  gstin_is_active: boolean | null;
  einvoice_enabled: boolean | null;
  ewaybill_enabled: boolean | null;
  is_whatsapp_same: boolean;
  /** "Operational Permissions" of the location type. */
  permissions: { sale: boolean; purchase: boolean; stock: boolean; production: boolean };
  /** PAN shown in "Tax & Statutory Details" is the legal entity's. */
  legal_entity: { id: string; legal_name: string; trade_name: string | null; pan: string | null };
}

export interface BranchSummary {
  total: number;
  active: number;
  inactive: number;
  by_tag: Record<LocationTag, number>;
  /** Plan's max_locations; null = unlimited (or no live subscription). */
  plan_limit: number | null;
  can_add: boolean;
}

/** GET /location-masters/gstin/:gstin ("Verify GSTIN"). */
export interface BranchGstinCheck {
  gstin: string;
  valid: true;
  state_code: string;
  state_name: string | null;
  pan: string;
  /** Active legal entity of the business with this PAN (where a new GSTIN would be registered). */
  legal_entity: { id: string; legal_name: string; pan: string | null } | null;
  /** The business's registration for this GSTIN, if it has one. */
  gst_registration: { id: string; legal_entity_master_id: string; is_active: boolean; einvoice_enabled: boolean; ewaybill_enabled: boolean } | null;
  used_by_locations: { id: string; location_master_code: number; location_name: string }[];
  /** false until a GST Suvidha Provider is connected ("GSTIN Synced" badge). */
  portal_configured: boolean;
  provider: string;
  portal_details: TaxpayerDetails | null;
  is_active_taxpayer: boolean | null;
}
