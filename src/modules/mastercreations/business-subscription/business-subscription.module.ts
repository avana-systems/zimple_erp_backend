import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CentralDataPlanModule } from '../../main/central-data-plan/central-data-plan.module';
import { BusinessSubscriptionController } from './business-subscription.controller';
import { BusinessSubscriptionModel } from './business-subscription.model';
import { BusinessSubscriptionService } from './business-subscription.service';

@Module({
  // CentralDataPlanModule first: the subscription model's association needs CentralDataPlanModel registered.
  imports: [CentralDataPlanModule, SequelizeModule.forFeature([BusinessSubscriptionModel])],
  controllers: [BusinessSubscriptionController],
  providers: [BusinessSubscriptionService],
  exports: [BusinessSubscriptionService],
})
export class BusinessSubscriptionModule {}
