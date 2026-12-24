import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AccountsMasterModule } from '../../accounts/accounts-master/accounts-master.module';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { PurchaseOrderLedgerService } from './purchase-order-ledger.service';
import { PurchaseOrderRegisterController } from './purchase-order-register.controller';
import { PurchaseOrderRegisterDetailsModel, PurchaseOrderRegisterModel } from './purchase-order-register.model';
import { PurchaseOrderRegisterService } from './purchase-order-register.service';

@Module({
  imports: [SequelizeModule.forFeature([PurchaseOrderRegisterModel, PurchaseOrderRegisterDetailsModel]), AccountsMasterModule, StockRegisterModule],
  controllers: [PurchaseOrderRegisterController],
  providers: [PurchaseOrderRegisterService, PurchaseOrderLedgerService],
  exports: [PurchaseOrderRegisterService, PurchaseOrderLedgerService],
})
export class PurchaseOrderRegisterModule {}
