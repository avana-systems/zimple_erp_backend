import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../stock-register/stock-register.module';
import { StockReservationController } from './stock-reservation.controller';
import { StockReservationModel } from './stock-reservation.model';
import { StockReservationService } from './stock-reservation.service';

@Module({
  imports: [SequelizeModule.forFeature([StockReservationModel]), StockRegisterModule],
  controllers: [StockReservationController],
  providers: [StockReservationService],
})
export class StockReservationModule {}
