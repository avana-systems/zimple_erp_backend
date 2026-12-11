export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface SmsMessage {
  /** E.164, e.g. +919845012345 */
  to: string;
  text: string;
  /** DLT content template id — required by Indian SMS gateways. */
  templateId?: string;
}

/**
 * Email transport abstraction (SMS and WhatsApp have their own gateway layers in ./sms and ./whatsapp). Implement this for SES / SMTP / MSG91 / Twilio and bind it to
 * NOTIFICATION_PROVIDER in NotificationModule — no auth code needs to change.
 */
export interface NotificationProvider {
  /** Short transport name reported back to callers (e.g. 'log', 'msg91'). */
  readonly name: string;
  sendEmail(message: EmailMessage): Promise<void>;
}

export const NOTIFICATION_PROVIDER = Symbol('NOTIFICATION_PROVIDER');

export type OtpPurposeLabel = 'email_verification' | 'mobile_verification' | 'password_reset';
