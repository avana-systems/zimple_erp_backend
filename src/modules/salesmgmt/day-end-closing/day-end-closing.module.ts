import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { CashierShiftModule } from '../cashier-shift/cashier-shift.module';
import { DayEndClosingController, ShiftDayEndController } from './day-end-closing.controller';
import { DayEndClosingModel } from './day-end-closing.model';
import { DayEndClosingService } from './day-end-closing.service';

@Module({
  imports: [SequelizeModule.forFeature([DayEndClosingModel]), StockRegisterModule, CashierShiftModule],
  controllers: [DayEndClosingController, ShiftDayEndController],
  providers: [DayEndClosingService],
})
export class DayEndClosingModule {}
