import { Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { SalesContextService } from '../sales-document/sales-context.service';
import { SalesDocumentService } from '../sales-document/sales-document.service';

/** Delivery challans (SRD 3.13-3.14) on the shared sales document engine. */
@Injectable()
export class SalesDeliveryChallanRegisterService extends SalesDocumentService {
  protected readonly type = 'sales_delivery_challan' as const;

  constructor(sales: SalesContextService, context: PostingContextService, posting: StockPostingService, sequelize: Sequelize) {
    super(sales, context, posting, sequelize);
  }
}
