import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemBinAssignmentController } from './item-bin-assignment.controller';
import { ItemBinAssignmentModel } from './item-bin-assignment.model';
import { ItemBinAssignmentService } from './item-bin-assignment.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemBinAssignmentModel])],
  controllers: [ItemBinAssignmentController],
  providers: [ItemBinAssignmentService],
})
export class ItemBinAssignmentModule {}
