import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { SalesBillPendingController } from './sales-bill-pending.controller';
import { SalesBillPendingModel } from './sales-bill-pending.model';
import { SalesBillPendingService } from './sales-bill-pending.service';

@Module({
  imports: [SequelizeModule.forFeature([SalesBillPendingModel])],
  controllers: [SalesBillPendingController],
  providers: [SalesBillPendingService],
})
export class SalesBillPendingModule {}
