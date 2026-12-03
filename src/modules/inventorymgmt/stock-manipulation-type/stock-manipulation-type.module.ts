import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockManipulationTypeController } from './stock-manipulation-type.controller';
import { StockManipulationTypeModel } from './stock-manipulation-type.model';
import { StockManipulationTypeService } from './stock-manipulation-type.service';

@Module({
  imports: [SequelizeModule.forFeature([StockManipulationTypeModel])],
  controllers: [StockManipulationTypeController],
  providers: [StockManipulationTypeService],
  exports: [StockManipulationTypeService],
})
export class StockManipulationTypeModule {}
