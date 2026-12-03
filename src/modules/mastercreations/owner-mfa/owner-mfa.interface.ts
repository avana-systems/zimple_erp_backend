/** mastercreations.owner_mfa_recovery_code row. */
export interface IOwnerMfaRecoveryCode {
  id: string;
  owner_id: string;
  code_hash: string;
  consumed_at: Date | null;
  created_at: Date;
}

export interface MfaStatus {
  enabled: boolean;
  method: 'totp' | null;
  recovery_codes_remaining: number;
}

export interface MfaSetupResult {
  secret: string;
  otpauth_url: string;
  qr_code_data_url: string;
}
