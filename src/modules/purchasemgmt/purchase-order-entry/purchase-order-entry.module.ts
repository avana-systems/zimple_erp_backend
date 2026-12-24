import { Module } from '@nestjs/common';
import { PurchaseInvoiceRegisterModule } from '../purchase-invoice-register/purchase-invoice-register.module';
import { PurchaseOrderRegisterModule } from '../purchase-order-register/purchase-order-register.module';
import { ReorderSuggestionModule } from '../reorder-suggestion/reorder-suggestion.module';
import { PurchaseOrderEntryController } from './purchase-order-entry.controller';
import { PurchaseOrderEntryService } from './purchase-order-entry.service';

@Module({
  imports: [PurchaseInvoiceRegisterModule, PurchaseOrderRegisterModule, ReorderSuggestionModule],
  controllers: [PurchaseOrderEntryController],
  providers: [PurchaseOrderEntryService],
})
export class PurchaseOrderEntryModule {}
