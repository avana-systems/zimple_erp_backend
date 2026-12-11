import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { MediaModule } from '../../media/media.module';
import { ItemCatalogService } from './item-catalog.service';
import { ItemImageService } from './item-image.service';
import { ItemMasterController } from './item-master.controller';
import {
  ItemBarcodeModel,
  ItemBundleComponentModel,
  ItemMasterCategoryLinkModel,
  ItemMasterImageModel,
  ItemMasterIngredientModel,
  ItemMasterModel,
} from './item-master.model';
import { ItemMasterService } from './item-master.service';

@Module({
  imports: [
    SequelizeModule.forFeature([ItemMasterModel, ItemBarcodeModel, ItemMasterIngredientModel, ItemMasterCategoryLinkModel, ItemMasterImageModel, ItemBundleComponentModel]),
    MediaModule,
  ],
  controllers: [ItemMasterController],
  providers: [ItemMasterService, ItemCatalogService, ItemImageService],
  exports: [ItemMasterService],
})
export class ItemMasterModule {}
