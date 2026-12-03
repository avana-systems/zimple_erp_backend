import { Module } from '@nestjs/common';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { SalesContextService } from './sales-context.service';

/** Shared sales engine pieces: settings, customer / shift / day-end checks, line building and GST. */
@Module({
  imports: [StockRegisterModule],
  providers: [SalesContextService],
  exports: [SalesContextService],
})
export class SalesDocumentModule {}
