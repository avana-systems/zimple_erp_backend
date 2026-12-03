import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AccountsMasterModule } from '../../accounts/accounts-master/accounts-master.module';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { SupplierPaymentController } from './supplier-payment.controller';
import { SupplierPaymentAllocationModel, SupplierPaymentModel } from './supplier-payment.model';
import { SupplierPaymentService } from './supplier-payment.service';

@Module({
  imports: [SequelizeModule.forFeature([SupplierPaymentModel, SupplierPaymentAllocationModel]), AccountsMasterModule, StockRegisterModule],
  controllers: [SupplierPaymentController],
  providers: [SupplierPaymentService],
  exports: [SupplierPaymentService],
})
export class SupplierPaymentModule {}
