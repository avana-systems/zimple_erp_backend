import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { SalesDocumentModule } from '../sales-document/sales-document.module';
import { SalesRegisterModule } from '../sales-register/sales-register.module';
import { SalesOrderRegisterController } from './sales-order-register.controller';
import { SalesOrderRegisterDetailsModel, SalesOrderRegisterModel } from './sales-order-register.model';
import { SalesOrderRegisterService } from './sales-order-register.service';

@Module({
  imports: [SequelizeModule.forFeature([SalesOrderRegisterModel, SalesOrderRegisterDetailsModel]), StockRegisterModule, SalesDocumentModule, SalesRegisterModule],
  controllers: [SalesOrderRegisterController],
  providers: [SalesOrderRegisterService],
  exports: [SalesOrderRegisterService],
})
export class SalesOrderRegisterModule {}
