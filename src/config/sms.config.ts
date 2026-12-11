import { registerAs } from '@nestjs/config';

/** Placeholder password shipped in .env.example. While the password is empty or still this value, Gupshup SMS runs in dry-run mode. */
export const GUPSHUP_SMS_DUMMY_PASSWORD = 'dummy-gupshup-sms-password';

export const MOBILE_OTP_CHANNELS = ['whatsapp', 'sms'] as const;
export type MobileOtpChannel = (typeof MOBILE_OTP_CHANNELS)[number];

export interface GupshupSmsConfig {
  userId: string;
  password: string;
  baseUrl: string;
  /** DLT-registered 6-character sender id (header), e.g. ZIMPLE. */
  senderId: string;
  /** DLT principal entity id (PE ID) of the business sending the SMS. */
  principalEntityId: string;
  /** DLT content template id of the OTP message; the OTP text must match that template exactly. */
  otpTemplateId: string;
  timeoutMs: number;
  /** true when no real password is set: SMS are logged, never sent. */
  dryRun: boolean;
}

export interface SmsConfig {
  /** Which SmsProvider to use: "gupshup" (default) or "log". New gateways register under their own name. */
  provider: string;
  /**
   * Text of OTP SMS, with {code} and {minutes} placeholders. In India it must match the DLT template registered
   * under GUPSHUP_SMS_OTP_TEMPLATE_ID word for word.
   */
  otpText: string;
  /** Channels for OTPs to a mobile number, in order of preference (OTP_MOBILE_CHANNELS, default whatsapp,sms). */
  otpMobileChannels: MobileOtpChannel[];
  /** fallback = the next channel is used only when the previous one fails; all = every channel gets the code. */
  otpMobileDelivery: 'fallback' | 'all';
  gupshup: GupshupSmsConfig;
}

export default registerAs('sms', (): SmsConfig => {
  const password = (process.env.GUPSHUP_SMS_PASSWORD ?? GUPSHUP_SMS_DUMMY_PASSWORD).trim();
  const channels = (process.env.OTP_MOBILE_CHANNELS ?? 'whatsapp,sms').split(',').map((c) => c.trim().toLowerCase()).filter(Boolean);
  const unknown = channels.filter((c) => !(MOBILE_OTP_CHANNELS as readonly string[]).includes(c));
  const delivery = (process.env.OTP_MOBILE_DELIVERY ?? 'fallback').trim().toLowerCase();

  if (!channels.length || unknown.length) throw new Error(`OTP_MOBILE_CHANNELS must list whatsapp and/or sms (got "${process.env.OTP_MOBILE_CHANNELS}")`);
  if (delivery !== 'fallback' && delivery !== 'all') throw new Error('OTP_MOBILE_DELIVERY must be fallback or all');

  return {
    provider: (process.env.SMS_PROVIDER ?? 'gupshup').trim().toLowerCase(),
    otpText: process.env.OTP_SMS_TEXT || '{code} is your Zimple verification code. It expires in {minutes} minutes. Do not share it with anyone.',
    otpMobileChannels: [...new Set(channels)] as MobileOtpChannel[],
    otpMobileDelivery: delivery,
    gupshup: {
      userId: process.env.GUPSHUP_SMS_USER_ID ?? '2000000000',
      password,
      baseUrl: process.env.GUPSHUP_SMS_BASE_URL ?? 'https://enterprise.smsgupshup.com/GatewayAPI/rest',
      senderId: process.env.GUPSHUP_SMS_SENDER_ID ?? 'ZIMPLE',
      principalEntityId: process.env.GUPSHUP_SMS_PRINCIPAL_ENTITY_ID ?? '',
      otpTemplateId: process.env.GUPSHUP_SMS_OTP_TEMPLATE_ID ?? '',
      timeoutMs: parseInt(process.env.GUPSHUP_SMS_TIMEOUT_MS ?? '10000', 10),
      dryRun: !password || password === GUPSHUP_SMS_DUMMY_PASSWORD,
    },
  };
});
