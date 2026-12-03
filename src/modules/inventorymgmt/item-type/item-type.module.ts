import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemTypeController } from './item-type.controller';
import { ItemTypeModel } from './item-type.model';
import { ItemTypeService } from './item-type.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemTypeModel])],
  controllers: [ItemTypeController],
  providers: [ItemTypeService],
  exports: [ItemTypeService],
})
export class ItemTypeModule {}
