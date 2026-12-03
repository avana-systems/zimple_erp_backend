import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemReorderLevelController } from './item-reorder-level.controller';
import { ItemReorderLevelModel } from './item-reorder-level.model';
import { ItemReorderLevelService } from './item-reorder-level.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemReorderLevelModel])],
  controllers: [ItemReorderLevelController],
  providers: [ItemReorderLevelService],
})
export class ItemReorderLevelModule {}
