import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { StockRegisterModule } from '../../inventorymgmt/stock-register/stock-register.module';
import { SalesDocumentModule } from '../sales-document/sales-document.module';
import { CreditNoteController } from './credit-note.controller';
import { CreditNoteModel } from './credit-note.model';
import { CreditNoteService } from './credit-note.service';

@Module({
  imports: [SequelizeModule.forFeature([CreditNoteModel]), SalesDocumentModule, StockRegisterModule],
  controllers: [CreditNoteController],
  providers: [CreditNoteService],
  exports: [CreditNoteService],
})
export class CreditNoteModule {}
