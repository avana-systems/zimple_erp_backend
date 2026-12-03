import { Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { SalesContextService } from '../sales-document/sales-context.service';
import { SalesDocumentService } from '../sales-document/sales-document.service';

/** Sales orders (SRD 3.09-3.10) on the shared sales document engine. */
@Injectable()
export class SalesOrderRegisterService extends SalesDocumentService {
  protected readonly type = 'sales_order' as const;

  constructor(sales: SalesContextService, context: PostingContextService, posting: StockPostingService, sequelize: Sequelize) {
    super(sales, context, posting, sequelize);
  }
}
