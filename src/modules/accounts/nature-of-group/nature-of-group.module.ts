import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { NatureOfGroupController } from './nature-of-group.controller';
import { NatureOfGroupModel } from './nature-of-group.model';
import { NatureOfGroupService } from './nature-of-group.service';

@Module({
  imports: [SequelizeModule.forFeature([NatureOfGroupModel])],
  controllers: [NatureOfGroupController],
  providers: [NatureOfGroupService],
  exports: [NatureOfGroupService],
})
export class NatureOfGroupModule {}
