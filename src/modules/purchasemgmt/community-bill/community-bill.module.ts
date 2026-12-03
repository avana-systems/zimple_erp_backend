import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AccountsMasterModule } from '../../accounts/accounts-master/accounts-master.module';
import { PurchaseInvoiceRegisterModule } from '../purchase-invoice-register/purchase-invoice-register.module';
import { CommunityBillController } from './community-bill.controller';
import { CommunityBillShareModel, CommunityItemMappingModel } from './community-bill.model';
import { CommunityBillService } from './community-bill.service';

@Module({
  imports: [SequelizeModule.forFeature([CommunityBillShareModel, CommunityItemMappingModel]), AccountsMasterModule, PurchaseInvoiceRegisterModule],
  controllers: [CommunityBillController],
  providers: [CommunityBillService],
})
export class CommunityBillModule {}
