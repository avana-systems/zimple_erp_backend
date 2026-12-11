import { SmsMessage } from '../notification.interface';

export interface SmsSendResult {
  provider: string;
  /** submitted = accepted by the gateway; dry_run = logged only (no real credentials); logged = log provider */
  status: 'submitted' | 'dry_run' | 'logged';
  message_id: string | null;
}

/**
 * An SMS gateway. To add one (MSG91, Twilio, Kaleyra, …): implement this, add it to SMS_PROVIDERS under a name,
 * and set SMS_PROVIDER to that name. Throw on a failed send.
 */
export interface SmsProvider {
  readonly name: string;
  send(message: SmsMessage): Promise<SmsSendResult>;
}

export const SMS_PROVIDER = Symbol('SMS_PROVIDER');
