import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../stock-register/stock-register.module';
import { PhysicalStockTakingController } from './physical-stock-taking.controller';
import { PhysicalStockTakingDetailModel, PhysicalStockTakingModel } from './physical-stock-taking.model';
import { PhysicalStockTakingService } from './physical-stock-taking.service';

@Module({
  imports: [SequelizeModule.forFeature([PhysicalStockTakingModel, PhysicalStockTakingDetailModel]), StockRegisterModule],
  controllers: [PhysicalStockTakingController],
  providers: [PhysicalStockTakingService],
})
export class PhysicalStockTakingModule {}
