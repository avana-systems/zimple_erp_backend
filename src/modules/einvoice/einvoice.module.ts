import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EinvoiceConfig } from '../../config/einvoice.config';
import { EinvoiceController } from './einvoice.controller';
import { EINVOICE_PROVIDER, EinvoiceProvider } from './einvoice.interface';
import { EinvoiceScheduler } from './einvoice.scheduler';
import { EinvoiceService } from './einvoice.service';
import { DryRunEinvoiceProvider } from './providers/dry-run.provider';
import { NicIrpEinvoiceProvider } from './providers/nic-irp.provider';

/** GST e-invoice (IRP). EINVOICE_PROVIDER picks "nic" (needs client id / secret / public key) or "dry_run". */
@Module({
  controllers: [EinvoiceController],
  providers: [
    {
      provide: EINVOICE_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): EinvoiceProvider => {
        const cfg = config.getOrThrow<EinvoiceConfig>('einvoice');

        new Logger('EinvoiceModule').log(`e-invoice provider: ${cfg.provider}${cfg.provider === 'nic' ? ` (${cfg.nic.baseUrl})` : ''}`);

        return cfg.provider === 'nic' ? new NicIrpEinvoiceProvider(cfg.nic) : new DryRunEinvoiceProvider();
      },
    },
    EinvoiceService,
    EinvoiceScheduler,
  ],
  exports: [EinvoiceService],
})
export class EinvoiceModule {}
