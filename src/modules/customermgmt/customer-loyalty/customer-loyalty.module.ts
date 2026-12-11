import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CustomerLoyaltyController } from './customer-loyalty.controller';
import { CustomerLoyaltyLedgerModel, LoyaltySettingModel } from './customer-loyalty.model';
import { CustomerLoyaltyService } from './customer-loyalty.service';

@Module({
  imports: [SequelizeModule.forFeature([LoyaltySettingModel, CustomerLoyaltyLedgerModel])],
  controllers: [CustomerLoyaltyController],
  providers: [CustomerLoyaltyService],
  exports: [CustomerLoyaltyService],
})
export class CustomerLoyaltyModule {}
