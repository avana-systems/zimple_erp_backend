import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CustomerNotificationModule } from '../../customermgmt/customer-notification/customer-notification.module';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { SalesDocumentModule } from '../sales-document/sales-document.module';
import { SalesRegisterModule } from '../sales-register/sales-register.module';
import { SalesQuotationRegisterController } from './sales-quotation-register.controller';
import { SalesQuotationRegisterDetailsModel, SalesQuotationRegisterModel } from './sales-quotation-register.model';
import { SalesQuotationRegisterService } from './sales-quotation-register.service';

@Module({
  imports: [
    SequelizeModule.forFeature([SalesQuotationRegisterModel, SalesQuotationRegisterDetailsModel]),
    StockRegisterModule,
    SalesDocumentModule,
    // Item search / scan / fast picks of the POS, offered to quotation users without the bill permission.
    SalesRegisterModule,
    CustomerNotificationModule,
  ],
  controllers: [SalesQuotationRegisterController],
  providers: [SalesQuotationRegisterService],
})
export class SalesQuotationRegisterModule {}
