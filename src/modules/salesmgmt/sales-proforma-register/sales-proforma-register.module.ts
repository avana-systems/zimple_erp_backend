import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { SalesDocumentModule } from '../sales-document/sales-document.module';
import { SalesRegisterModule } from '../sales-register/sales-register.module';
import { SalesProformaRegisterController } from './sales-proforma-register.controller';
import { SalesProformaRegisterDetailsModel, SalesProformaRegisterModel } from './sales-proforma-register.model';
import { SalesProformaRegisterService } from './sales-proforma-register.service';

@Module({
  imports: [SequelizeModule.forFeature([SalesProformaRegisterModel, SalesProformaRegisterDetailsModel]), StockRegisterModule, SalesDocumentModule, SalesRegisterModule],
  controllers: [SalesProformaRegisterController],
  providers: [SalesProformaRegisterService],
})
export class SalesProformaRegisterModule {}
