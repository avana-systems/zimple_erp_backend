import { Module } from '@nestjs/common';
import { PurchasePriceHistoryController } from './purchase-price-history.controller';
import { PurchasePriceHistoryService } from './purchase-price-history.service';

@Module({
  controllers: [PurchasePriceHistoryController],
  providers: [PurchasePriceHistoryService],
  exports: [PurchasePriceHistoryService],
})
export class PurchasePriceHistoryModule {}
