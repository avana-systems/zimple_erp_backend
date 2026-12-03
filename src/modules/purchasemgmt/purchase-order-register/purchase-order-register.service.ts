import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { LinkResult, PurchaseBuildContext, PurchaseDocumentService, RegisterRepo } from '../purchase-document/purchase-document.service';
import { PURCHASE_ORDER_REGISTER_CONFIG } from './purchase-order-register.interface';
import { PurchaseOrderRegisterDetailsModel, PurchaseOrderRegisterModel } from './purchase-order-register.model';

/**
 * Purchase orders (SRD §3.4 A). Posting approves the order; no stock moves.
 * Challans and invoices can then link to it. An order with live challans/invoices cannot be cancelled.
 */
@Injectable()
export class PurchaseOrderRegisterService extends PurchaseDocumentService<PurchaseOrderRegisterModel, PurchaseOrderRegisterDetailsModel> {
  protected readonly config = PURCHASE_ORDER_REGISTER_CONFIG;

  constructor(
    @InjectModel(PurchaseOrderRegisterModel) headers: typeof PurchaseOrderRegisterModel,
    @InjectModel(PurchaseOrderRegisterDetailsModel) lines: typeof PurchaseOrderRegisterDetailsModel,
    accounts: AccountsMasterService,
    context: PostingContextService,
    posting: StockPostingService,
    sequelize: Sequelize,
  ) {
    super(headers as unknown as RegisterRepo<PurchaseOrderRegisterModel>, lines as unknown as RegisterRepo<PurchaseOrderRegisterDetailsModel>, accounts, context, posting, sequelize);
  }

  protected async resolveLinks(): Promise<LinkResult> {
    return { header: {}, parentLines: new Map() };
  }

  protected extraHeader(_ctx: PurchaseBuildContext, dto: Record<string, unknown>) {
    return { expected_date: (dto.expected_date as string | undefined) ?? null };
  }

  protected async assertNoDependents(header: PurchaseOrderRegisterModel, transaction: Transaction) {
    await this.assertNotReferenced(header, 'purchase_challan_register', 'purchase_order_register_id', 'purchase challans', transaction);
    await this.assertNotReferenced(header, 'purchase_invoice_register', 'purchase_order_register_id', 'purchase invoices', transaction);
  }
}

