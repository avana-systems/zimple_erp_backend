import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../stock-register/stock-register.module';
import { ProductionVoucherController } from './production-voucher.controller';
import { ItemBomDetailsModel, ItemBomModel, ProductionVoucherDetailsModel, ProductionVoucherModel } from './production-voucher.model';
import { ProductionVoucherService } from './production-voucher.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemBomModel, ItemBomDetailsModel, ProductionVoucherModel, ProductionVoucherDetailsModel]), StockRegisterModule],
  controllers: [ProductionVoucherController],
  providers: [ProductionVoucherService],
})
export class ProductionVoucherModule {}
