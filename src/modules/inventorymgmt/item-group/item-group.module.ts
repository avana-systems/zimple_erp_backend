import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemGroupController } from './item-group.controller';
import { ItemGroupModel } from './item-group.model';
import { ItemGroupService } from './item-group.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemGroupModel])],
  controllers: [ItemGroupController],
  providers: [ItemGroupService],
  exports: [ItemGroupService],
})
export class ItemGroupModule {}
