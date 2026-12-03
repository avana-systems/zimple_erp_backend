import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../stock-register/stock-register.module';
import { PriceTagsPrintingController } from './price-tags-printing.controller';
import { PriceTagsPrintingModel } from './price-tags-printing.model';
import { PriceTagsPrintingService } from './price-tags-printing.service';

@Module({
  imports: [SequelizeModule.forFeature([PriceTagsPrintingModel]), StockRegisterModule],
  controllers: [PriceTagsPrintingController],
  providers: [PriceTagsPrintingService],
  exports: [PriceTagsPrintingService],
})
export class PriceTagsPrintingModule {}
