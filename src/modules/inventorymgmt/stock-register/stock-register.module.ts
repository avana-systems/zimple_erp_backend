import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { PostingContextService } from './posting-context.service';
import { StockPostingService } from './stock-posting.service';
import { StockRegisterController } from './stock-register.controller';
import { ItemChildBarcodeModel, StockLedgerModel, StockRegisterModel } from './stock-register.model';
import { StockRegisterService } from './stock-register.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemChildBarcodeModel, StockRegisterModel, StockLedgerModel])],
  controllers: [StockRegisterController],
  providers: [StockRegisterService, StockPostingService, PostingContextService],
  exports: [StockPostingService, PostingContextService, StockRegisterService],
})
export class StockRegisterModule {}
