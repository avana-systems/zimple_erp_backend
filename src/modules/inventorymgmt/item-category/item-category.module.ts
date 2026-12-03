import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemCategoryController } from './item-category.controller';
import { ItemCategoryModel } from './item-category.model';
import { ItemCategoryService } from './item-category.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemCategoryModel])],
  controllers: [ItemCategoryController],
  providers: [ItemCategoryService],
  exports: [ItemCategoryService],
})
export class ItemCategoryModule {}
