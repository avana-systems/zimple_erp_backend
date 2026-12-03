import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { PurchaseApprovalController } from './purchase-approval.controller';
import { PurchaseApprovalRequestModel, PurchaseApprovalRuleModel } from './purchase-approval.model';
import { PurchaseApprovalService } from './purchase-approval.service';

@Module({
  imports: [SequelizeModule.forFeature([PurchaseApprovalRuleModel, PurchaseApprovalRequestModel])],
  controllers: [PurchaseApprovalController],
  providers: [PurchaseApprovalService],
  exports: [PurchaseApprovalService],
})
export class PurchaseApprovalModule {}
