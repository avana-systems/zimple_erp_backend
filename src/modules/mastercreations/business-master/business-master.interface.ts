import { TaxpayerDetails } from '../../external-lookup/external-lookup.interface';
import { IGstRegistration } from '../gst-registration/gst-registration.interface';
import { ILegalEntityMaster } from '../legal-entity-master/legal-entity-master.interface';
import { ILocationMaster } from '../location-master/location-master.interface';
import { TokenPair } from '../owner-session/owner-session.interface';

export enum BusinessStatus {
  Onboarding = 'onboarding',
  Active = 'active',
  Suspended = 'suspended',
  Closed = 'closed',
}

export const STOCK_POSTING_POINTS = ['invoice', 'delivery'] as const;
export const COSTING_METHODS = ['weighted_average', 'fifo'] as const;
export const BATCH_PICK_RULES = ['fefo', 'fifo', 'manual'] as const;
export const NEGATIVE_STOCK_POLICIES = ['block', 'warn', 'allow'] as const;
export const OFFLINE_STOCK_POLICIES = ['allow_and_flag', 'block'] as const;

/** Business Details screen: "Business Industry / Category". */
export const INDUSTRY_CATEGORIES = [
  { value: 'fmcg_wholesale_grocery', label: 'FMCG & Wholesale Grocery' },
  { value: 'supermarket_retail', label: 'Supermarket / Retail Store' },
  { value: 'pharmacy', label: 'Pharmacy & Medical Store' },
  { value: 'apparel_footwear', label: 'Apparel & Footwear' },
  { value: 'electronics_appliances', label: 'Electronics & Appliances' },
  { value: 'hardware_building', label: 'Hardware & Building Materials' },
  { value: 'restaurant_food', label: 'Restaurant & Food Service' },
  { value: 'bakery_sweets', label: 'Bakery & Sweets' },
  { value: 'stationery_books', label: 'Stationery & Books' },
  { value: 'jewellery', label: 'Jewellery' },
  { value: 'auto_parts', label: 'Automobile Parts' },
  { value: 'distribution', label: 'Distribution / Stockist' },
  { value: 'manufacturing', label: 'Manufacturing' },
  { value: 'other', label: 'Other' },
] as const;

/** Business Details screen: "POS Billing Counters / Outlets". */
export const POS_COUNTER_RANGES = [
  { value: '1', label: 'Single Counter' },
  { value: '2_5', label: '2 to 5 Counters (Multi-till POS)' },
  { value: '6_10', label: '6 to 10 Counters' },
  { value: '11_plus', label: 'More than 10 Counters / Multi-outlet' },
] as const;

export type IndustryCategory = (typeof INDUSTRY_CATEGORIES)[number]['value'];
export type PosCounterRange = (typeof POS_COUNTER_RANGES)[number]['value'];
export const INDUSTRY_CATEGORY_VALUES = INDUSTRY_CATEGORIES.map((c) => c.value);
export const POS_COUNTER_RANGE_VALUES = POS_COUNTER_RANGES.map((c) => c.value);

/** Name and location type of the location created at registration. */
export const PRIMARY_LOCATION_NAME = 'Primary Office';
export const PRIMARY_LOCATION_TYPE_NAME = 'Head Office';

/** mastercreations.business_master row (client BusinessMaster) — the tenant. */
export interface IBusinessMaster {
  id: string;
  business_master_code: number;
  owner_id: string;
  business_name: string;
  email: string | null;
  mobile: string | null;
  whatsapp: string | null;
  address1: string | null;
  address2: string | null;
  city: string | null;
  pin: string | null;
  district: string | null;
  state_code: string | null;
  country: string;
  industry_category: IndustryCategory | null;
  pos_counter_range: PosCounterRange | null;
  status: BusinessStatus;
  currency_code: string;
  time_zone: string;
  stock_posting_point: string;
  costing_method: string;
  batch_pick_rule: string;
  negative_stock_policy: string;
  offline_stock_policy: string;
  cpp_enabled: boolean;
  quick_customer_add: boolean;
  setup_completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export type IBusinessMasterCreation = Pick<IBusinessMaster, 'owner_id' | 'business_name'> &
  Partial<
    Pick<
      IBusinessMaster,
      | 'status'
      | 'currency_code'
      | 'time_zone'
      | 'email'
      | 'mobile'
      | 'whatsapp'
      | 'address1'
      | 'address2'
      | 'city'
      | 'pin'
      | 'district'
      | 'state_code'
      | 'industry_category'
      | 'pos_counter_range'
    >
  >;

export interface BusinessRegistrationResult {
  business: IBusinessMaster;
  legal_entity: ILegalEntityMaster;
  gst_registration: IGstRegistration | null;
  primary_location: ILocationMaster;
  subscription: { status: string; plan_code: string; trial_ends_at: Date | null };
  tokens: TokenPair;
}

/** GET /business-masters/gstin/:gstin — what the form can fill in from the GSTIN alone. */
export interface GstinLookupResult {
  gstin: string;
  valid: true;
  state_code: string;
  state_name: string | null;
  pan: string;
  /** false until a GST Suvidha Provider is connected; portal_details is then always null. */
  portal_configured: boolean;
  /** Legal name, status, constitution and address from the GST portal, when a provider is connected. */
  portal_details: TaxpayerDetails | null;
}

export type SetupStepKey = 'business_profile' | 'legal_entity' | 'gst_registration' | 'location' | 'financial_year' | 'employees';

export interface SetupStep {
  key: SetupStepKey;
  title: string;
  required: boolean;
  done: boolean;
  count?: number;
}

/** Initial Company Setup Wizard progress. */
export interface SetupStatus {
  business_status: BusinessStatus;
  setup_completed_at: Date | null;
  can_complete: boolean;
  steps: SetupStep[];
}
