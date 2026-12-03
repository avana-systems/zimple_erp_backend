import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemMasterController } from './item-master.controller';
import { ItemBarcodeModel, ItemMasterIngredientModel, ItemMasterModel } from './item-master.model';
import { ItemMasterService } from './item-master.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemMasterModel, ItemBarcodeModel, ItemMasterIngredientModel])],
  controllers: [ItemMasterController],
  providers: [ItemMasterService],
  exports: [ItemMasterService],
})
export class ItemMasterModule {}
