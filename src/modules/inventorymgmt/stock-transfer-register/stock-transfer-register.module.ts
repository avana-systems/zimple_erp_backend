import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../stock-register/stock-register.module';
import { StockTransferRegisterController } from './stock-transfer-register.controller';
import { StockTransferRegisterDetailsModel, StockTransferRegisterModel } from './stock-transfer-register.model';
import { StockTransferRegisterService } from './stock-transfer-register.service';

@Module({
  imports: [SequelizeModule.forFeature([StockTransferRegisterModel, StockTransferRegisterDetailsModel]), StockRegisterModule],
  controllers: [StockTransferRegisterController],
  providers: [StockTransferRegisterService],
})
export class StockTransferRegisterModule {}
