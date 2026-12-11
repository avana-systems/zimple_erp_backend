import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { Cron } from '@nestjs/schedule';
import { Op } from 'sequelize';
import { SchedulerConfig } from '../../../config/scheduler.config';
import { ItemDraftModel } from './item-draft.model';

/** Item drafts untouched for this long are deleted. */
export const ITEM_DRAFT_RETENTION_DAYS = 90;

/** Nightly job: deletes abandoned item drafts. SCHEDULER_ENABLED=false turns it off. */
@Injectable()
export class ItemDraftCleanupJob {
  private readonly logger = new Logger('ItemDraftCleanupJob');
  private readonly enabled: boolean;

  constructor(
    @InjectModel(ItemDraftModel) private readonly drafts: typeof ItemDraftModel,
    config: ConfigService,
  ) {
    this.enabled = config.getOrThrow<SchedulerConfig>('scheduler').enabled;
  }

  /** 03:10 every day in SCHEDULER_TIME_ZONE (default Asia/Kolkata). */
  @Cron('10 3 * * *', { name: 'item-draft-cleanup', timeZone: process.env.SCHEDULER_TIME_ZONE || 'Asia/Kolkata' })
  async purge(): Promise<number> {
    if (!this.enabled) return 0;

    try {
      const cutoff = new Date(Date.now() - ITEM_DRAFT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
      const deleted = await this.drafts.destroy({ where: { updated_at: { [Op.lt]: cutoff } } });

      if (deleted) this.logger.log(`Deleted ${deleted} item draft(s) untouched for ${ITEM_DRAFT_RETENTION_DAYS} days`);

      return deleted;
    } catch (err) {
      this.logger.error('Item draft cleanup failed', err instanceof Error ? err.stack : String(err));

      return 0;
    }
  }
}
