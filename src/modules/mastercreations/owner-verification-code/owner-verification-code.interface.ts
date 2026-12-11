import { MobileOtpChannel } from '../../../config/sms.config';

export enum OtpPurpose {
  EmailVerification = 'email_verification',
  MobileVerification = 'mobile_verification',
  PasswordReset = 'password_reset',
}

export type OtpChannel = 'email' | 'sms';

/** mastercreations.owner_verification_code row. */
export interface IOwnerVerificationCode {
  id: string;
  owner_id: string | null;
  purpose: OtpPurpose;
  channel: OtpChannel;
  target: string;
  code_hash: string;
  attempts: number;
  max_attempts: number;
  expires_at: Date;
  consumed_at: Date | null;
  created_at: Date;
}

export type IOwnerVerificationCodeCreation = Pick<
  IOwnerVerificationCode,
  'purpose' | 'channel' | 'target' | 'code_hash' | 'expires_at' | 'max_attempts'
> &
  Partial<Pick<IOwnerVerificationCode, 'owner_id'>>;

export interface IssueOtpInput {
  purpose: OtpPurpose;
  channel: OtpChannel;
  /** email address or E.164 mobile */
  target: string;
  ownerId?: string | null;
  /** Mobile OTPs only: WhatsApp number when it differs from the mobile, and a channel the user asked for. */
  whatsappTo?: string | null;
  via?: MobileOtpChannel;
}
