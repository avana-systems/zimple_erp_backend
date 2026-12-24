import { Module } from '@nestjs/common';
import { PurchaseOrderRegisterModule } from '../purchase-order-register/purchase-order-register.module';
import { ReorderSuggestionController } from './reorder-suggestion.controller';
import { ReorderSuggestionService } from './reorder-suggestion.service';

@Module({
  imports: [PurchaseOrderRegisterModule],
  controllers: [ReorderSuggestionController],
  providers: [ReorderSuggestionService],
  exports: [ReorderSuggestionService],
})
export class ReorderSuggestionModule {}
