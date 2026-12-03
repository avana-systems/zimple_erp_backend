import { Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { SalesContextService } from '../sales-document/sales-context.service';
import { SalesDocumentService } from '../sales-document/sales-document.service';

/** Proforma invoices (SRD 3.11-3.12) on the shared sales document engine. */
@Injectable()
export class SalesProformaRegisterService extends SalesDocumentService {
  protected readonly type = 'sales_proforma' as const;

  constructor(sales: SalesContextService, context: PostingContextService, posting: StockPostingService, sequelize: Sequelize) {
    super(sales, context, posting, sequelize);
  }
}
