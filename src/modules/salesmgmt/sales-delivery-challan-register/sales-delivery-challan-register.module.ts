import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { SalesDocumentModule } from '../sales-document/sales-document.module';
import { SalesDeliveryChallanRegisterController } from './sales-delivery-challan-register.controller';
import { SalesDeliveryChallanRegisterDetailsModel, SalesDeliveryChallanRegisterModel } from './sales-delivery-challan-register.model';
import { SalesDeliveryChallanRegisterService } from './sales-delivery-challan-register.service';

@Module({
  imports: [SequelizeModule.forFeature([SalesDeliveryChallanRegisterModel, SalesDeliveryChallanRegisterDetailsModel]), StockRegisterModule, SalesDocumentModule],
  controllers: [SalesDeliveryChallanRegisterController],
  providers: [SalesDeliveryChallanRegisterService],
})
export class SalesDeliveryChallanRegisterModule {}
