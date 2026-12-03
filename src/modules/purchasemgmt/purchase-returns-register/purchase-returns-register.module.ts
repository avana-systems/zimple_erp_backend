import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AccountsMasterModule } from '../../accounts/accounts-master/accounts-master.module';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { PurchaseReturnsRegisterController } from './purchase-returns-register.controller';
import { PurchaseReturnsRegisterDetailsModel, PurchaseReturnsRegisterModel } from './purchase-returns-register.model';
import { PurchaseReturnsRegisterService } from './purchase-returns-register.service';

@Module({
  imports: [SequelizeModule.forFeature([PurchaseReturnsRegisterModel, PurchaseReturnsRegisterDetailsModel]), AccountsMasterModule, StockRegisterModule],
  controllers: [PurchaseReturnsRegisterController],
  providers: [PurchaseReturnsRegisterService],
})
export class PurchaseReturnsRegisterModule {}
