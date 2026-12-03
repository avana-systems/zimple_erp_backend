import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AccountsMasterModule } from '../../accounts/accounts-master/accounts-master.module';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { PurchaseInvoiceRegisterController } from './purchase-invoice-register.controller';
import { PurchaseInvoiceRegisterDetailsModel, PurchaseInvoiceRegisterModel } from './purchase-invoice-register.model';
import { PurchaseInvoiceRegisterService } from './purchase-invoice-register.service';

@Module({
  imports: [SequelizeModule.forFeature([PurchaseInvoiceRegisterModel, PurchaseInvoiceRegisterDetailsModel]), AccountsMasterModule, StockRegisterModule],
  controllers: [PurchaseInvoiceRegisterController],
  providers: [PurchaseInvoiceRegisterService],
  exports: [PurchaseInvoiceRegisterService],
})
export class PurchaseInvoiceRegisterModule {}
