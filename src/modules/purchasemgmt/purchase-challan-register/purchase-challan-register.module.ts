import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AccountsMasterModule } from '../../accounts/accounts-master/accounts-master.module';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { PurchaseChallanRegisterController } from './purchase-challan-register.controller';
import { PurchaseChallanRegisterDetailsModel, PurchaseChallanRegisterModel } from './purchase-challan-register.model';
import { PurchaseChallanRegisterService } from './purchase-challan-register.service';

@Module({
  imports: [SequelizeModule.forFeature([PurchaseChallanRegisterModel, PurchaseChallanRegisterDetailsModel]), AccountsMasterModule, StockRegisterModule],
  controllers: [PurchaseChallanRegisterController],
  providers: [PurchaseChallanRegisterService],
})
export class PurchaseChallanRegisterModule {}
