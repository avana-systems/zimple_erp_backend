import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AccountsMasterModule } from '../../accounts/accounts-master/accounts-master.module';
import { CentralDataStateModule } from '../../main/central-data-state/central-data-state.module';
import { CustomerLoyaltyModule } from '../customer-loyalty/customer-loyalty.module';
import { CustomerNotificationModule } from '../customer-notification/customer-notification.module';
import { CustomerMasterAuditModel } from './customer-master-audit.model';
import { CustomerMasterController } from './customer-master.controller';
import { CustomerMasterModel } from './customer-master.model';
import { CustomerMasterService } from './customer-master.service';

@Module({
  imports: [SequelizeModule.forFeature([CustomerMasterModel, CustomerMasterAuditModel]), AccountsMasterModule, CentralDataStateModule, CustomerNotificationModule, CustomerLoyaltyModule],
  controllers: [CustomerMasterController],
  providers: [CustomerMasterService],
  exports: [CustomerMasterService],
})
export class CustomerMasterModule {}
