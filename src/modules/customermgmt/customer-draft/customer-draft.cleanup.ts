import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { Cron } from '@nestjs/schedule';
import { Op } from 'sequelize';
import { SchedulerConfig } from '../../../config/scheduler.config';
import { CustomerDraftModel } from './customer-draft.model';

/** Customer drafts untouched for this long are deleted. */
export const CUSTOMER_DRAFT_RETENTION_DAYS = 90;

/** Nightly job: deletes abandoned customer drafts. SCHEDULER_ENABLED=false turns it off. */
@Injectable()
export class CustomerDraftCleanupJob {
  private readonly logger = new Logger('CustomerDraftCleanupJob');
  private readonly enabled: boolean;

  constructor(
    @InjectModel(CustomerDraftModel) private readonly drafts: typeof CustomerDraftModel,
    config: ConfigService,
  ) {
    this.enabled = config.getOrThrow<SchedulerConfig>('scheduler').enabled;
  }

  /** 03:00 every day in SCHEDULER_TIME_ZONE (default Asia/Kolkata). */
  @Cron('0 3 * * *', { name: 'customer-draft-cleanup', timeZone: process.env.SCHEDULER_TIME_ZONE || 'Asia/Kolkata' })
  async purge(): Promise<number> {
    if (!this.enabled) return 0;

    try {
      const cutoff = new Date(Date.now() - CUSTOMER_DRAFT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
      const deleted = await this.drafts.destroy({ where: { updated_at: { [Op.lt]: cutoff } } });

      if (deleted) this.logger.log(`Deleted ${deleted} customer draft(s) untouched for ${CUSTOMER_DRAFT_RETENTION_DAYS} days`);

      return deleted;
    } catch (err) {
      this.logger.error('Customer draft cleanup failed', err instanceof Error ? err.stack : String(err));

      return 0;
    }
  }
}
