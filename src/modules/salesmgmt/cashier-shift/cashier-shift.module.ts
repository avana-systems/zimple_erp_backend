import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { SalesDocumentModule } from '../sales-document/sales-document.module';
import { CashierShiftController } from './cashier-shift.controller';
import { CashDrawerMovementModel, CashierShiftModel, CashierShiftTenderModel } from './cashier-shift.model';
import { CashierShiftService } from './cashier-shift.service';

@Module({
  imports: [SequelizeModule.forFeature([CashierShiftModel, CashDrawerMovementModel, CashierShiftTenderModel]), SalesDocumentModule],
  controllers: [CashierShiftController],
  providers: [CashierShiftService],
  exports: [CashierShiftService],
})
export class CashierShiftModule {}
