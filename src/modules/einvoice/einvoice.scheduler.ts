import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { EinvoiceConfig } from '../../config/einvoice.config';
import { SchedulerConfig } from '../../config/scheduler.config';
import { EinvoiceService } from './einvoice.service';

/** Every 10 minutes: IRNs for pending bills / credit notes. Needs SCHEDULER_ENABLED and EINVOICE_AUTO_GENERATE=true. */
@Injectable()
export class EinvoiceScheduler {
  private readonly logger = new Logger('EinvoiceScheduler');
  private readonly enabled: boolean;
  private running = false;

  constructor(
    private readonly einvoice: EinvoiceService,
    config: ConfigService,
  ) {
    this.enabled = config.getOrThrow<SchedulerConfig>('scheduler').enabled && config.getOrThrow<EinvoiceConfig>('einvoice').autoGenerate;
  }

  @Cron('*/10 * * * *', { name: 'einvoice-pending' })
  async run(): Promise<void> {
    if (!this.enabled || this.running) return;
    this.running = true;

    try {
      const r = await this.einvoice.processPending();

      if (r.attempted) this.logger.log(`IRNs: ${r.generated} generated, ${r.failed} failed of ${r.attempted}`);
    } catch (err) {
      this.logger.error('E-invoice run failed', err instanceof Error ? err.stack : String(err));
    } finally {
      this.running = false;
    }
  }
}
