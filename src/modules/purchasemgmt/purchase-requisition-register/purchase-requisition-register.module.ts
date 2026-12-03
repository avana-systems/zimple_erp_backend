import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { PurchaseOrderRegisterModule } from '../purchase-order-register/purchase-order-register.module';
import { PurchasePriceHistoryModule } from '../purchase-price-history/purchase-price-history.module';
import { PurchaseRequisitionRegisterController } from './purchase-requisition-register.controller';
import { PurchaseRequisitionRegisterDetailsModel, PurchaseRequisitionRegisterModel } from './purchase-requisition-register.model';
import { PurchaseRequisitionRegisterService } from './purchase-requisition-register.service';

@Module({
  imports: [
    SequelizeModule.forFeature([PurchaseRequisitionRegisterModel, PurchaseRequisitionRegisterDetailsModel]),
    StockRegisterModule,
    PurchaseOrderRegisterModule,
    PurchasePriceHistoryModule,
  ],
  controllers: [PurchaseRequisitionRegisterController],
  providers: [PurchaseRequisitionRegisterService],
})
export class PurchaseRequisitionRegisterModule {}
