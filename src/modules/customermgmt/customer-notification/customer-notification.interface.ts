import { WhatsAppTemplateKey } from '../../../config/whatsapp.config';

export const CUSTOMER_NOTIFICATION_TYPES = ['birthday_greeting', 'anniversary_greeting', 'monthly_statement', 'statement', 'quotation', 'proforma'] as const;
export type CustomerNotificationType = (typeof CUSTOMER_NOTIFICATION_TYPES)[number];

export const CUSTOMER_NOTIFICATION_STATUSES = ['pending', 'sent', 'dry_run', 'failed'] as const;
export type CustomerNotificationStatus = (typeof CUSTOMER_NOTIFICATION_STATUSES)[number];

/** A failed scheduled send is retried on the next run until it has been tried this many times. */
export const MAX_NOTIFICATION_ATTEMPTS = 3;

export interface ICustomerNotificationLog {
  business_id: string;
  id: string;
  customer_master_id: string;
  notification_type: CustomerNotificationType;
  period_key: string;
  channel: 'whatsapp';
  destination: string;
  message: string;
  status: CustomerNotificationStatus;
  provider: string | null;
  provider_message_id: string | null;
  error: string | null;
  attempts: number;
  sent_at: Date | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
}

export type ICustomerNotificationLogCreation = Omit<ICustomerNotificationLog, 'id' | 'created_at' | 'updated_at'>;

export interface CustomerNotificationRequest {
  businessId: string;
  customerId: string;
  type: CustomerNotificationType;
  /** Once-only key: a second request with the same (customer, type, period_key) is skipped unless the first failed. */
  periodKey: string;
  to: string;
  text: string;
  template?: { key: WhatsAppTemplateKey; params: string[] };
  /** Actor for manual sends; null for the scheduler. */
  actorId?: string | null;
}

export interface CustomerNotificationOutcome {
  /** skipped = already sent (or being sent) for this period */
  status: 'sent' | 'dry_run' | 'failed' | 'skipped';
  log_id: string | null;
  provider: string | null;
  provider_message_id: string | null;
  error: string | null;
}
