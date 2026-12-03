import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemSubGroupController } from './item-sub-group.controller';
import { ItemSubGroupModel } from './item-sub-group.model';
import { ItemSubGroupService } from './item-sub-group.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemSubGroupModel])],
  controllers: [ItemSubGroupController],
  providers: [ItemSubGroupService],
  exports: [ItemSubGroupService],
})
export class ItemSubGroupModule {}
