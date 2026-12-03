import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../stock-register/stock-register.module';
import { StockVoucherController } from './stock-voucher.controller';
import { StockVoucherDetailsModel, StockVoucherModel } from './stock-voucher.model';
import { StockVoucherService } from './stock-voucher.service';

@Module({
  imports: [SequelizeModule.forFeature([StockVoucherModel, StockVoucherDetailsModel]), StockRegisterModule],
  controllers: [StockVoucherController],
  providers: [StockVoucherService],
})
export class StockVoucherModule {}
