/** mastercreations.employee_session row. */
export interface IEmployeeSession {
  id: string;
  business_id: string;
  employee_master_id: string;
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

export type IEmployeeSessionCreation = Pick<IEmployeeSession, 'business_id' | 'employee_master_id' | 'refresh_token_hash' | 'expires_at'> &
  Partial<Pick<IEmployeeSession, 'id' | 'device_label' | 'user_agent' | 'ip_address'>>;
