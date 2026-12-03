export type { SessionSummary, TokenPair } from '../../../common/auth/base-session.service';

/** mastercreations.owner_session row. */
export interface IOwnerSession {
  id: string;
  owner_id: string;
  business_id: string | null;
  refresh_token_hash: string;
  device_label: string | null;
  user_agent: string | null;
  ip_address: string | null;
  last_used_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
  revoke_reason: string | null;
  created_at: Date;
  updated_at: Date;
}

export type IOwnerSessionCreation = Pick<IOwnerSession, 'owner_id' | 'refresh_token_hash' | 'expires_at'> &
  Partial<Pick<IOwnerSession, 'id' | 'business_id' | 'device_label' | 'user_agent' | 'ip_address'>>;
