export const CAMPAIGN_JOBS = ['birthday_greeting', 'anniversary_greeting', 'monthly_statement'] as const;
export type CampaignJob = (typeof CAMPAIGN_JOBS)[number];

/** Placeholders accepted in birthday_message / anniversary_message. */
export const CAMPAIGN_PLACEHOLDERS = ['{customer_name}', '{business_name}', '{points}', '{date}'] as const;

/** Default wording (same as the column defaults in the migration). */
export const DEFAULT_BIRTHDAY_MESSAGE =
  'Happy birthday, {customer_name}! Warm wishes from all of us at {business_name}. Shop with us today to earn double loyalty points.';
export const DEFAULT_ANNIVERSARY_MESSAGE =
  'Dear {customer_name}, your anniversary is coming up on {date}. {business_name} wishes you both a wonderful celebration!';

/**
 * When the hourly scheduler sends, in each business's own time zone: greetings from 09:00 local, monthly statements
 * from 08:00 local on the 1st (caught up until the 3rd if the server was down). Once-only per period, so a later
 * hour only picks up what was missed or failed.
 */
export const CAMPAIGN_SCHEDULE = {
  greetingFromHour: 9,
  statementFromHour: 8,
  statementLastDay: 3,
} as const;

export interface ICustomerCampaignSetting {
  business_id: string;
  id: string;
  birthday_enabled: boolean;
  birthday_message: string;
  anniversary_enabled: boolean;
  anniversary_days_before: number;
  anniversary_message: string;
  monthly_statement_enabled: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type ICustomerCampaignSettingCreation = Partial<Omit<ICustomerCampaignSetting, 'business_id'>> & Pick<ICustomerCampaignSetting, 'business_id'>;

export interface CampaignRunResult {
  job: CampaignJob;
  /** The business-local date the run was for. */
  date: string;
  /** Once-only key used in the message log (year for greetings, YYYY-MM for statements). */
  period_key: string;
  /** Customers who qualified (birthday/anniversary on the day, or e-bill customers with activity). */
  matched: number;
  sent: number;
  dry_run: number;
  /** Already messaged for this period. */
  skipped: number;
  failed: number;
  failures: { customer_master_id: string; error: string | null }[];
}
