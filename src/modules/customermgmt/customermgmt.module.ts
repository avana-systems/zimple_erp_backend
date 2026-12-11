import { Module } from '@nestjs/common';
import { CustomerCampaignModule } from './customer-campaign/customer-campaign.module';
import { CustomerDraftModule } from './customer-draft/customer-draft.module';
import { CustomerLoyaltyModule } from './customer-loyalty/customer-loyalty.module';
import { CustomerMasterModule } from './customer-master/customer-master.module';
import { CustomerNotificationModule } from './customer-notification/customer-notification.module';

/** Client module `customermgmt`: customers, their loyalty points, saved drafts and automatic WhatsApp messages. */
@Module({
  imports: [CustomerMasterModule, CustomerLoyaltyModule, CustomerDraftModule, CustomerNotificationModule, CustomerCampaignModule],
  exports: [CustomerMasterModule, CustomerLoyaltyModule],
})
export class CustomermgmtModule {}
