import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { SalesDocumentModule } from '../sales-document/sales-document.module';
import { SalesQuotationRegisterController } from './sales-quotation-register.controller';
import { SalesQuotationRegisterDetailsModel, SalesQuotationRegisterModel } from './sales-quotation-register.model';
import { SalesQuotationRegisterService } from './sales-quotation-register.service';

@Module({
  imports: [SequelizeModule.forFeature([SalesQuotationRegisterModel, SalesQuotationRegisterDetailsModel]), StockRegisterModule, SalesDocumentModule],
  controllers: [SalesQuotationRegisterController],
  providers: [SalesQuotationRegisterService],
})
export class SalesQuotationRegisterModule {}
