import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemUnitController } from './item-unit.controller';
import { ItemUnitModel } from './item-unit.model';
import { ItemUnitService } from './item-unit.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemUnitModel])],
  controllers: [ItemUnitController],
  providers: [ItemUnitService],
  exports: [ItemUnitService],
})
export class ItemUnitModule {}
