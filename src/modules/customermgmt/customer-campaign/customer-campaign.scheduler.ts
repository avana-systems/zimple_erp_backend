import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { SchedulerConfig } from '../../../config/scheduler.config';
import { CampaignJob } from './customer-campaign.interface';
import { CustomerCampaignService } from './customer-campaign.service';

/**
 * Cron jobs for customer campaigns. They run hourly; each business is handled once its own local time reaches the
 * send hour (CAMPAIGN_SCHEDULE), and messages are once-only, so extra runs (or several app instances) are harmless.
 * SCHEDULER_ENABLED=false turns them off.
 */
@Injectable()
export class CustomerCampaignScheduler {
  private readonly logger = new Logger('CustomerCampaignScheduler');
  private readonly enabled: boolean;
  private readonly running = new Set<CampaignJob>();

  constructor(
    private readonly campaigns: CustomerCampaignService,
    config: ConfigService,
  ) {
    this.enabled = config.getOrThrow<SchedulerConfig>('scheduler').enabled;
  }

  /** Birthday wishes, then anniversary wishes: every hour at :00. */
  @Cron('0 * * * *', { name: 'customer-greetings' })
  async greetings() {
    await this.execute('birthday_greeting');
    await this.execute('anniversary_greeting');
  }

  /** Monthly statements: every hour at :15 (due only on days 1–3 of the month, business-local). */
  @Cron('15 * * * *', { name: 'customer-monthly-statements' })
  async monthlyStatements() {
    await this.execute('monthly_statement');
  }

  private async execute(job: CampaignJob) {
    if (!this.enabled || this.running.has(job)) return;

    this.running.add(job);

    try {
      const total = await this.campaigns.runScheduled(job);

      if (total.businesses) this.logger.log(`${job}: ${total.businesses} business(es), sent ${total.sent}, dry run ${total.dry_run}, failed ${total.failed}`);
    } catch (err) {
      this.logger.error(`${job} run failed`, err instanceof Error ? err.stack : String(err));
    } finally {
      this.running.delete(job);
    }
  }
}
