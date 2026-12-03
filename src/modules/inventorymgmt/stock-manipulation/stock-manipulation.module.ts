import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../stock-register/stock-register.module';
import { StockManipulationController } from './stock-manipulation.controller';
import { StockManipulationModel } from './stock-manipulation.model';
import { StockManipulationService } from './stock-manipulation.service';

@Module({
  imports: [SequelizeModule.forFeature([StockManipulationModel]), StockRegisterModule],
  controllers: [StockManipulationController],
  providers: [StockManipulationService],
})
export class StockManipulationModule {}
