import { registerAs } from '@nestjs/config';

export interface AuthConfig {
  /** HMAC secret for access / MFA-challenge JWTs. */
  jwtSecret: string;
  accessTokenTtlSec: number;
  mfaChallengeTtlSec: number;
  refreshTokenTtlDays: number;
  /** 32-byte key (base64) for AES-256-GCM field encryption and OTP HMACs. */
  encryptionKey: Buffer;
  otpTtlMin: number;
  otpMaxAttempts: number;
  otpResendCooldownSec: number;
  /**
   * Testing hack: a fixed code (e.g. 123456) accepted in place of any issued OTP. null = off.
   * Always null when NODE_ENV=production, whatever OTP_MASTER_CODE says.
   */
  otpMasterCode: string | null;
  /** OTP_MASTER_CODE was set but ignored because NODE_ENV=production. */
  otpMasterCodeBlocked: boolean;
  loginMaxAttempts: number;
  lockoutMin: number;
  /** Issuer label shown in authenticator apps. */
  totpIssuer: string;
}

export default registerAs('auth', (): AuthConfig => {
  const key = Buffer.from(process.env.ENCRYPTION_KEY ?? '', 'base64');

  if (key.length !== 32) {
    throw new Error('ENCRYPTION_KEY must be 32 bytes, base64-encoded (openssl rand -base64 32)');
  }

  const masterCode = (process.env.OTP_MASTER_CODE ?? '').trim();
  const production = (process.env.NODE_ENV ?? 'development') === 'production';

  if (masterCode && !/^\d{6}$/.test(masterCode)) {
    throw new Error('OTP_MASTER_CODE must be 6 digits (or empty to turn it off)');
  }

  const int = (name: string, fallback: number) => parseInt(process.env[name] ?? String(fallback), 10);

  return {
    jwtSecret: process.env.JWT_SECRET as string,
    accessTokenTtlSec: int('JWT_ACCESS_TTL_SEC', 900),
    mfaChallengeTtlSec: int('MFA_CHALLENGE_TTL_SEC', 300),
    refreshTokenTtlDays: int('REFRESH_TOKEN_TTL_DAYS', 30),
    encryptionKey: key,
    otpTtlMin: int('OTP_TTL_MIN', 10),
    otpMaxAttempts: int('OTP_MAX_ATTEMPTS', 5),
    otpResendCooldownSec: int('OTP_RESEND_COOLDOWN_SEC', 60),
    otpMasterCode: masterCode && !production ? masterCode : null,
    otpMasterCodeBlocked: !!masterCode && production,
    loginMaxAttempts: int('LOGIN_MAX_ATTEMPTS', 5),
    lockoutMin: int('LOGIN_LOCKOUT_MIN', 15),
    totpIssuer: process.env.TOTP_ISSUER ?? 'Zimple ERP',
  };
});
