import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { PurchaseBillPendingController } from './purchase-bill-pending.controller';
import { PurchaseBillPendingModel } from './purchase-bill-pending.model';
import { PurchaseBillPendingService } from './purchase-bill-pending.service';

@Module({
  imports: [SequelizeModule.forFeature([PurchaseBillPendingModel])],
  controllers: [PurchaseBillPendingController],
  providers: [PurchaseBillPendingService],
  exports: [PurchaseBillPendingService],
})
export class PurchaseBillPendingModule {}
