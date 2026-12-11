import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CustomerMasterModule } from '../customer-master/customer-master.module';
import { CustomerNotificationModule } from '../customer-notification/customer-notification.module';
import { CustomerCampaignController } from './customer-campaign.controller';
import { CustomerCampaignSettingModel } from './customer-campaign.model';
import { CustomerCampaignScheduler } from './customer-campaign.scheduler';
import { CustomerCampaignService } from './customer-campaign.service';

@Module({
  imports: [SequelizeModule.forFeature([CustomerCampaignSettingModel]), CustomerMasterModule, CustomerNotificationModule],
  controllers: [CustomerCampaignController],
  providers: [CustomerCampaignService, CustomerCampaignScheduler],
})
export class CustomerCampaignModule {}
