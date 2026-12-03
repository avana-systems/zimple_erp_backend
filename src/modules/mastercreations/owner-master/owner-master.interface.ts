export enum OwnerStatus {
  PendingVerification = 'pending_verification',
  Active = 'active',
  Suspended = 'suspended',
  Disabled = 'disabled',
}

/** mastercreations.owner_master row (client OwnerMaster). */
export interface IOwnerMaster {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  mobile: string | null;
  whatsapp: string | null;
  password_hash: string | null;
  mfa_secret_enc: Buffer | null;
  mfa_enabled: boolean;
  status: OwnerStatus;
  address1: string | null;
  address2: string | null;
  city: string | null;
  pin: string | null;
  district: string | null;
  state: string | null;
  country: string;
  email_verified_at: Date | null;
  mobile_verified_at: Date | null;
  failed_login_count: number;
  locked_until: Date | null;
  password_changed_at: Date | null;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export type IOwnerMasterCreation = Pick<IOwnerMaster, 'first_name'> &
  Partial<Pick<IOwnerMaster, 'last_name' | 'email' | 'mobile' | 'password_hash' | 'status' | 'password_changed_at'>>;

/** The business the session is working in, as shown on /me. */
export interface ActiveBusinessSummary {
  business_id: string;
  business_master_code: number;
  business_name: string;
  status: string;
}
