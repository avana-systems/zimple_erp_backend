import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemIngredientsMasterController } from './item-ingredients-master.controller';
import { ItemIngredientsMasterModel } from './item-ingredients-master.model';
import { ItemIngredientsMasterService } from './item-ingredients-master.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemIngredientsMasterModel])],
  controllers: [ItemIngredientsMasterController],
  providers: [ItemIngredientsMasterService],
  exports: [ItemIngredientsMasterService],
})
export class ItemIngredientsMasterModule {}
