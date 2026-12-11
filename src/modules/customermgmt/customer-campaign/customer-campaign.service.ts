import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CustomerMasterService } from '../customer-master/customer-master.service';
import { CustomerNotificationOutcome, MAX_NOTIFICATION_ATTEMPTS } from '../customer-notification/customer-notification.interface';
import { CustomerNotificationService } from '../customer-notification/customer-notification.service';
import { RunCampaignDto, UpdateCustomerCampaignSettingDto } from './customer-campaign.dto';
import { CAMPAIGN_SCHEDULE, CampaignJob, CampaignRunResult } from './customer-campaign.interface';
import { CustomerCampaignSettingModel } from './customer-campaign.model';

interface BusinessClock {
  id: string;
  business_name: string;
  /** business-local date YYYY-MM-DD */
  today: string;
  /** business-local hour 0–23 */
  hour: number;
}

interface GreetingTarget {
  id: string;
  customer_name: string;
  customer_whatsapp: string;
  customer_loyalty_points: number;
}

/** Day and month of a YYYY-MM-DD date, e.g. "12 December". */
const dayMonth = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/**
 * Automatic customer messages on WhatsApp: birthday wishes, anniversary wishes ahead of the date, and the monthly
 * statement for customers with e-Bill auto on. Each message is once-only per period (see CustomerNotificationService).
 */
@Injectable()
export class CustomerCampaignService {
  private readonly logger = new Logger(CustomerCampaignService.name);

  constructor(
    @InjectModel(CustomerCampaignSettingModel) private readonly settingsModel: typeof CustomerCampaignSettingModel,
    private readonly customers: CustomerMasterService,
    private readonly notifications: CustomerNotificationService,
    private readonly sequelize: Sequelize,
  ) {}

  // ---------- settings ----------

  /** The business's campaign settings; created with the defaults (greetings off, monthly statement on) on first use. */
  async settings(businessId: string): Promise<CustomerCampaignSettingModel> {
    const [row] = await this.settingsModel.findOrCreate({ where: { business_id: businessId }, defaults: { business_id: businessId } });

    return row;
  }

  async updateSettings(auth: BusinessAuthUser, dto: UpdateCustomerCampaignSettingDto) {
    const settings = await this.settings(auth.businessId);

    return settings.update({ ...dto, updated_by: auth.actorId });
  }

  // ---------- running ----------

  /** "Run now" for one business (ignores the on/off switches and the send hour). */
  async runNow(auth: BusinessAuthUser, dto: RunCampaignDto): Promise<CampaignRunResult> {
    const clock = await this.clock(auth.businessId);

    return this.run(dto.job, { ...clock, today: dto.date ?? clock.today }, await this.settings(auth.businessId));
  }

  /**
   * Scheduler entry point: every active or onboarding business whose local time has reached the send hour and that
   * has the job switched on. One business failing does not stop the others.
   */
  async runScheduled(job: CampaignJob): Promise<{ businesses: number; sent: number; dry_run: number; failed: number }> {
    const clocks = await this.sequelize.query<BusinessClock>(
      `SELECT id, business_name,
              to_char(now() AT TIME ZONE time_zone, 'YYYY-MM-DD') AS today,
              extract(hour FROM now() AT TIME ZONE time_zone)::int AS hour
         FROM mastercreations.business_master
        WHERE status IN ('active', 'onboarding')`,
      { type: QueryTypes.SELECT },
    );
    const total = { businesses: 0, sent: 0, dry_run: 0, failed: 0 };

    for (const clock of clocks) {
      if (!this.isDue(job, clock)) continue;

      try {
        const settings = await this.settings(clock.id);
        const enabled =
          job === 'birthday_greeting' ? settings.birthday_enabled : job === 'anniversary_greeting' ? settings.anniversary_enabled : settings.monthly_statement_enabled;

        if (!enabled) continue;

        const result = await this.run(job, clock, settings);

        total.businesses++;
        total.sent += result.sent;
        total.dry_run += result.dry_run;
        total.failed += result.failed;
      } catch (err) {
        this.logger.error(`${job} failed for business ${clock.id}`, err instanceof Error ? err.stack : String(err));
      }
    }

    return total;
  }

  private isDue(job: CampaignJob, { today, hour }: BusinessClock) {
    if (job === 'monthly_statement') {
      return Number(today.slice(8, 10)) <= CAMPAIGN_SCHEDULE.statementLastDay && hour >= CAMPAIGN_SCHEDULE.statementFromHour;
    }

    return hour >= CAMPAIGN_SCHEDULE.greetingFromHour;
  }

  private async clock(businessId: string): Promise<BusinessClock> {
    const [clock] = await this.sequelize.query<BusinessClock>(
      `SELECT id, business_name, to_char(now() AT TIME ZONE time_zone, 'YYYY-MM-DD') AS today,
              extract(hour FROM now() AT TIME ZONE time_zone)::int AS hour
         FROM mastercreations.business_master WHERE id = $1`,
      { bind: [businessId], type: QueryTypes.SELECT },
    );

    return clock;
  }

  private run(job: CampaignJob, clock: BusinessClock, settings: CustomerCampaignSettingModel) {
    switch (job) {
      case 'birthday_greeting':
        return this.greet(job, clock, clock.today, settings.birthday_message);
      case 'anniversary_greeting':
        return this.greet(job, clock, this.addDays(clock.today, settings.anniversary_days_before), settings.anniversary_message);
      case 'monthly_statement':
        return this.monthlyStatements(clock);
    }
  }

  /** Birthday on `target`, or anniversary on `target` (= today + days before). A 29 February date is greeted on the 28th in other years. */
  private async greet(job: 'birthday_greeting' | 'anniversary_greeting', clock: BusinessClock, target: string, template: string) {
    const column = job === 'birthday_greeting' ? 'customer_birthdate' : 'customer_anniversary';
    const year = Number(target.slice(0, 4));
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const feb28NonLeap = !isLeap && target.slice(5) === '02-28';
    const customers = await this.sequelize.query<GreetingTarget>(
      `SELECT id, customer_name, customer_whatsapp, customer_loyalty_points
         FROM customermgmt.customer_master
        WHERE business_id = $1 AND is_active AND customer_whatsapp IS NOT NULL AND ${column} IS NOT NULL
          AND (to_char(${column}, 'MM-DD') = $2 OR ($3 AND to_char(${column}, 'MM-DD') = '02-29'))
        ORDER BY customer_name`,
      { bind: [clock.id, target.slice(5), feb28NonLeap], type: QueryTypes.SELECT },
    );
    const periodKey = String(year);
    const result = this.emptyResult(job, clock.today, periodKey);

    for (const c of customers) {
      const values: Record<string, string> = {
        customer_name: c.customer_name,
        business_name: clock.business_name,
        points: String(c.customer_loyalty_points ?? 0),
        date: dayMonth(target),
      };
      const text = template.replace(/\{(customer_name|business_name|points|date)\}/g, (_, key: string) => values[key]);
      const params =
        job === 'birthday_greeting' ? [values.customer_name, values.business_name] : [values.customer_name, values.date, values.business_name];

      this.tally(
        result,
        c.id,
        await this.notifications.send({
          businessId: clock.id,
          customerId: c.id,
          type: job,
          periodKey,
          to: c.customer_whatsapp,
          text,
          template: { key: job, params },
        }),
      );
    }

    return result;
  }

  /**
   * Last month's statement for each active customer with e-Bill auto and a WhatsApp number who had a posted bill
   * in that month or still owes money. Customers already sent this month's statement are skipped in SQL.
   */
  private async monthlyStatements(clock: BusinessClock) {
    const [{ from, to }] = await this.sequelize.query<{ from: string; to: string }>(
      `SELECT to_char(date_trunc('month', $1::date) - interval '1 month', 'YYYY-MM-DD') AS "from",
              to_char(date_trunc('month', $1::date) - interval '1 day', 'YYYY-MM-DD') AS "to"`,
      { bind: [clock.today], type: QueryTypes.SELECT },
    );
    const periodKey = from.slice(0, 7);
    const customers = await this.sequelize.query<{ id: string; customer_whatsapp: string }>(
      `SELECT c.id, c.customer_whatsapp
         FROM customermgmt.customer_master c
        WHERE c.business_id = $1 AND c.is_active AND c.customer_ebill_auto AND c.customer_whatsapp IS NOT NULL
          AND EXISTS (SELECT 1 FROM salesmgmt.sales_register s
                       WHERE s.business_id = c.business_id AND s.customer_master_id = c.id AND s.status = 'posted'
                         AND (s.balance_due > 0 OR s.business_date BETWEEN $3::date AND $4::date))
          AND NOT EXISTS (SELECT 1 FROM customermgmt.customer_notification_log l
                           WHERE l.business_id = c.business_id AND l.customer_master_id = c.id
                             AND l.notification_type = 'monthly_statement' AND l.period_key = $2
                             AND (l.status <> 'failed' OR l.attempts >= $5))
        ORDER BY c.customer_name`,
      { bind: [clock.id, periodKey, from, to, MAX_NOTIFICATION_ATTEMPTS], type: QueryTypes.SELECT },
    );
    const result = this.emptyResult('monthly_statement', clock.today, periodKey);

    for (const c of customers) {
      try {
        const { text, templateParams } = await this.customers.statementMessage(clock.id, c.id, { from, to });

        this.tally(
          result,
          c.id,
          await this.notifications.send({
            businessId: clock.id,
            customerId: c.id,
            type: 'monthly_statement',
            periodKey,
            to: c.customer_whatsapp,
            text,
            template: { key: 'customer_statement', params: templateParams },
          }),
        );
      } catch (err) {
        this.tally(result, c.id, { status: 'failed', log_id: null, provider: null, provider_message_id: null, error: err instanceof Error ? err.message : String(err) });
      }
    }

    return result;
  }

  private addDays(date: string, days: number) {
    const d = new Date(`${date}T00:00:00Z`);

    d.setUTCDate(d.getUTCDate() + days);

    return d.toISOString().slice(0, 10);
  }

  private emptyResult(job: CampaignJob, date: string, periodKey: string): CampaignRunResult {
    return { job, date, period_key: periodKey, matched: 0, sent: 0, dry_run: 0, skipped: 0, failed: 0, failures: [] };
  }

  private tally(result: CampaignRunResult, customerId: string, outcome: CustomerNotificationOutcome) {
    result.matched++;
    result[outcome.status]++;

    if (outcome.status === 'failed' && result.failures.length < 20) {
      result.failures.push({ customer_master_id: customerId, error: outcome.error });
    }
  }
}
