import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AccountsMasterModule } from '../../accounts/accounts-master/accounts-master.module';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { PurchaseChallanReturnRegisterController } from './purchase-challan-return-register.controller';
import { PurchaseChallanReturnRegisterDetailsModel, PurchaseChallanReturnRegisterModel } from './purchase-challan-return-register.model';
import { PurchaseChallanReturnRegisterService } from './purchase-challan-return-register.service';

@Module({
  imports: [SequelizeModule.forFeature([PurchaseChallanReturnRegisterModel, PurchaseChallanReturnRegisterDetailsModel]), AccountsMasterModule, StockRegisterModule],
  controllers: [PurchaseChallanReturnRegisterController],
  providers: [PurchaseChallanReturnRegisterService],
})
export class PurchaseChallanReturnRegisterModule {}
