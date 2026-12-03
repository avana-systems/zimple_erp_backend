import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CentralDataPlanController } from './central-data-plan.controller';
import { CentralDataPlanModel } from './central-data-plan.model';
import { CentralDataPlanService } from './central-data-plan.service';

@Module({
  imports: [SequelizeModule.forFeature([CentralDataPlanModel])],
  controllers: [CentralDataPlanController],
  providers: [CentralDataPlanService],
  exports: [CentralDataPlanService],
})
export class CentralDataPlanModule {}
