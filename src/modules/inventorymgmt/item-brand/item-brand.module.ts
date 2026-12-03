import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemBrandController } from './item-brand.controller';
import { ItemBrandModel } from './item-brand.model';
import { ItemBrandService } from './item-brand.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemBrandModel])],
  controllers: [ItemBrandController],
  providers: [ItemBrandService],
  exports: [ItemBrandService],
})
export class ItemBrandModule {}
