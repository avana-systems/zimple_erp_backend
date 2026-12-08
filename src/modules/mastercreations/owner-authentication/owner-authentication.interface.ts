import { TokenPair } from '../owner-session/owner-session.interface';
import { BusinessMasterModel } from '../business-master/business-master.model';
import { OwnerMasterModel } from '../owner-master/owner-master.model';

export interface LoginResult {
  mfa_required: false;
  owner: OwnerMasterModel;
  tokens: TokenPair;
  /** Businesses the owner can open. If exactly one, the tokens are already bound to it. */
  businesses: BusinessMasterModel[];
  active_business_id: string | null;
}

export interface MfaChallengeResult {
  mfa_required: true;
  mfa_token: string;
  expires_in: number;
}

export interface SignupResult {
  owner_id: string;
  email: string | null;
  username: string | null;
  verification: { channel: 'email'; expires_in_min: number };
}

export interface MessageResult {
  message: string;
}
