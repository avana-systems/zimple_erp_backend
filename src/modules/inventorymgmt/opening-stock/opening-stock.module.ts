import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../stock-register/stock-register.module';
import { OpeningStockController } from './opening-stock.controller';
import { OpeningStockModel } from './opening-stock.model';
import { OpeningStockService } from './opening-stock.service';

@Module({
  imports: [SequelizeModule.forFeature([OpeningStockModel]), StockRegisterModule],
  controllers: [OpeningStockController],
  providers: [OpeningStockService],
})
export class OpeningStockModule {}
