import { IsBoolean, IsDateString, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { CAMPAIGN_JOBS, CampaignJob } from './customer-campaign.interface';

export class UpdateCustomerCampaignSettingDto {
  /** Send a WhatsApp greeting on the customer's birthday. */
  @IsOptional()
  @IsBoolean()
  birthday_enabled?: boolean;

  /**
   * Placeholders: {customer_name}, {business_name}, {points}, {date}
   * @example 'Happy birthday, {customer_name}! Warm wishes from {business_name}. You have {points} loyalty points.'
   */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  birthday_message?: string;

  /** Send a WhatsApp greeting ahead of the customer's anniversary. */
  @IsOptional()
  @IsBoolean()
  anniversary_enabled?: boolean;

  /**
   * Days before the anniversary to send (0 = on the day).
   * @example 3
   */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  anniversary_days_before?: number;

  /**
   * Placeholders: {customer_name}, {business_name}, {points}, {date} (the anniversary, e.g. "12 December")
   * @example 'Dear {customer_name}, your anniversary is on {date}. Best wishes from {business_name}!'
   */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  anniversary_message?: string;

  /** On the 1st, send last month's statement to customers who have "e-Bill auto" on. */
  @IsOptional()
  @IsBoolean()
  monthly_statement_enabled?: boolean;
}

export class RunCampaignDto {
  /** Which job to run now for this business. */
  @IsIn(CAMPAIGN_JOBS)
  job!: CampaignJob;

  /**
   * Run as if today were this date (business-local). Defaults to today. For monthly_statement the statement covers
   * the month before this date.
   * @example '2026-12-09'
   */
  @IsOptional()
  @IsDateString({ strict: true })
  date?: string;
}
