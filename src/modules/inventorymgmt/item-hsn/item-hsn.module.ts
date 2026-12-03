import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemHsnController } from './item-hsn.controller';
import { ItemHsnModel } from './item-hsn.model';
import { ItemHsnService } from './item-hsn.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemHsnModel])],
  controllers: [ItemHsnController],
  providers: [ItemHsnService],
  exports: [ItemHsnService],
})
export class ItemHsnModule {}
