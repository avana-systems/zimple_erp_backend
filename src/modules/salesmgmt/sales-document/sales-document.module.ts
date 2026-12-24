import { Module } from '@nestjs/common';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { SalesAdvanceService } from './sales-advance.service';
import { SalesContextService } from './sales-context.service';

/** Shared sales engine pieces: settings, customer / shift / day-end checks, line building and GST, advance receipts. */
@Module({
  imports: [StockRegisterModule],
  providers: [SalesContextService, SalesAdvanceService],
  exports: [SalesContextService, SalesAdvanceService],
})
export class SalesDocumentModule {}
