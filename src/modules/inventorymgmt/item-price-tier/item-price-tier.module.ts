import { Module } from '@nestjs/common';
import { ItemPriceTierController } from './item-price-tier.controller';
import { ItemPriceTierService } from './item-price-tier.service';

@Module({
  controllers: [ItemPriceTierController],
  providers: [ItemPriceTierService],
  exports: [ItemPriceTierService],
})
export class ItemPriceTierModule {}
