import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AccountsMasterModule } from '../../accounts/accounts-master/accounts-master.module';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { PurchaseBillPendingModule } from '../purchase-bill-pending/purchase-bill-pending.module';
import { SupplierPaymentModule } from '../supplier-payment/supplier-payment.module';
import { PurchaseEntryController } from './purchase-entry.controller';
import { PurchaseEntryService } from './purchase-entry.service';
import { PurchaseInvoiceRegisterController } from './purchase-invoice-register.controller';
import { PurchaseInvoiceRegisterDetailsModel, PurchaseInvoiceRegisterModel } from './purchase-invoice-register.model';
import { PurchaseInvoiceRegisterService } from './purchase-invoice-register.service';
import { PurchaseMatchService } from './purchase-match.service';

@Module({
  imports: [
    SequelizeModule.forFeature([PurchaseInvoiceRegisterModel, PurchaseInvoiceRegisterDetailsModel]),
    AccountsMasterModule,
    StockRegisterModule,
    SupplierPaymentModule,
    PurchaseBillPendingModule,
  ],
  controllers: [PurchaseInvoiceRegisterController, PurchaseEntryController],
  providers: [PurchaseInvoiceRegisterService, PurchaseEntryService, PurchaseMatchService],
  exports: [PurchaseInvoiceRegisterService, PurchaseMatchService, PurchaseEntryService],
})
export class PurchaseInvoiceRegisterModule {}
