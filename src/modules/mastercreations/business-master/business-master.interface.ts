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
  Partial<Pick<IBusinessMaster, 'status' | 'currency_code' | 'time_zone'>>;

export interface BusinessRegistrationResult {
  business: IBusinessMaster;
  subscription: { status: string; plan_code: string; trial_ends_at: Date | null };
  tokens: TokenPair;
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
