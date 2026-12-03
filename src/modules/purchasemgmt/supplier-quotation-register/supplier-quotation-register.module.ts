import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AccountsMasterModule } from '../../accounts/accounts-master/accounts-master.module';
import { PurchaseOrderRegisterModule } from '../purchase-order-register/purchase-order-register.module';
import { SupplierQuotationRegisterController } from './supplier-quotation-register.controller';
import { SupplierQuotationRegisterDetailsModel, SupplierQuotationRegisterModel } from './supplier-quotation-register.model';
import { SupplierQuotationRegisterService } from './supplier-quotation-register.service';

@Module({
  imports: [SequelizeModule.forFeature([SupplierQuotationRegisterModel, SupplierQuotationRegisterDetailsModel]), AccountsMasterModule, PurchaseOrderRegisterModule],
  controllers: [SupplierQuotationRegisterController],
  providers: [SupplierQuotationRegisterService],
})
export class SupplierQuotationRegisterModule {}
