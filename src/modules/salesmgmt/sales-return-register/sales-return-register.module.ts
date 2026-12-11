import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CustomerLoyaltyModule } from '../../customermgmt/customer-loyalty/customer-loyalty.module';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { CreditNoteModule } from '../credit-note/credit-note.module';
import { SalesDocumentModule } from '../sales-document/sales-document.module';
import { SalesReturnRegisterController } from './sales-return-register.controller';
import { SalesReturnRegisterDetailsModel, SalesReturnRegisterModel, SalesReturnRegisterMopModel } from './sales-return-register.model';
import { SalesReturnRegisterService } from './sales-return-register.service';

@Module({
  imports: [
    SequelizeModule.forFeature([SalesReturnRegisterModel, SalesReturnRegisterDetailsModel, SalesReturnRegisterMopModel]),
    StockRegisterModule,
    CustomerLoyaltyModule,
    SalesDocumentModule,
    CreditNoteModule,
  ],
  controllers: [SalesReturnRegisterController],
  providers: [SalesReturnRegisterService],
})
export class SalesReturnRegisterModule {}
