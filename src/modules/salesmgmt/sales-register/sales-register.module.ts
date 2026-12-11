import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CustomerLoyaltyModule } from '../../customermgmt/customer-loyalty/customer-loyalty.module';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { SalesDocumentModule } from '../sales-document/sales-document.module';
import { SalesRegisterController } from './sales-register.controller';
import { SalesRegisterDetailsModel, SalesRegisterModel, SalesRegisterMopModel, SalesRegisterStatusControlModel } from './sales-register.model';
import { SalesRegisterService } from './sales-register.service';

@Module({
  imports: [
    SequelizeModule.forFeature([SalesRegisterModel, SalesRegisterDetailsModel, SalesRegisterMopModel, SalesRegisterStatusControlModel]),
    StockRegisterModule,
    CustomerLoyaltyModule,
    SalesDocumentModule,
  ],
  controllers: [SalesRegisterController],
  providers: [SalesRegisterService],
  exports: [SalesRegisterService],
})
export class SalesRegisterModule {}
