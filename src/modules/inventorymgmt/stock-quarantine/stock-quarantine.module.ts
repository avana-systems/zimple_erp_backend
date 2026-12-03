import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../stock-register/stock-register.module';
import { StockQuarantineController } from './stock-quarantine.controller';
import { StockQuarantineModel } from './stock-quarantine.model';
import { StockQuarantineService } from './stock-quarantine.service';

@Module({
  imports: [SequelizeModule.forFeature([StockQuarantineModel]), StockRegisterModule],
  controllers: [StockQuarantineController],
  providers: [StockQuarantineService],
})
export class StockQuarantineModule {}
