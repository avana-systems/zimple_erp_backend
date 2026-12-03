import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { LinkResult, PurchaseBuildContext, PurchaseDocumentService, RegisterRepo, StockPlanLine } from '../purchase-document/purchase-document.service';
import { PURCHASE_INVOICE_REGISTER_CONFIG } from './purchase-invoice-register.interface';
import { PurchaseInvoiceRegisterDetailsModel, PurchaseInvoiceRegisterModel } from './purchase-invoice-register.model';

/**
 * Purchase invoices / supplier bills (SRD §3.4 C).
 *  - The supplier's bill number is required and unique per supplier and financial year (until cancelled).
 *  - A challan can be billed by one live invoice. Lines copied from a challan that already moved stock
 *    take over its lot and do not move stock again; every other line is received on posting.
 *  - Due date defaults to bill date + the supplier's credit days.
 */
@Injectable()
export class PurchaseInvoiceRegisterService extends PurchaseDocumentService<PurchaseInvoiceRegisterModel, PurchaseInvoiceRegisterDetailsModel> {
  protected readonly config = PURCHASE_INVOICE_REGISTER_CONFIG;
  protected readonly parentLineColumn = 'purchase_challan_register_details_id';
  protected readonly docNoRequired = true;

  constructor(
    @InjectModel(PurchaseInvoiceRegisterModel) headers: typeof PurchaseInvoiceRegisterModel,
    @InjectModel(PurchaseInvoiceRegisterDetailsModel) lines: typeof PurchaseInvoiceRegisterDetailsModel,
    accounts: AccountsMasterService,
    context: PostingContextService,
    posting: StockPostingService,
    sequelize: Sequelize,
  ) {
    super(headers as unknown as RegisterRepo<PurchaseInvoiceRegisterModel>, lines as unknown as RegisterRepo<PurchaseInvoiceRegisterDetailsModel>, accounts, context, posting, sequelize);
  }

  protected async resolveLinks(ctx: PurchaseBuildContext, dto: Record<string, unknown>): Promise<LinkResult> {
    const challanId = dto.purchase_challan_register_id as string | undefined;
    let orderId = (dto.purchase_order_register_id as string | undefined) ?? null;
    let parentLines: LinkResult['parentLines'] = new Map();

    if (challanId) {
      const challan = await this.linkedHeader(ctx, 'purchase_challan_register', challanId, 'Purchase challan');
      const [billed] = await this.sequelize.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM purchasemgmt.purchase_invoice_register
          WHERE business_id = $1 AND purchase_challan_register_id = $2 AND status <> 'cancelled' AND id IS DISTINCT FROM $3::uuid`,
        { bind: [ctx.auth.businessId, challanId, ctx.existingId], type: QueryTypes.SELECT, transaction: ctx.transaction },
      );

      if (billed.n > 0) throw new ConflictException({ message: 'This challan is already billed by another invoice', details: { code: 'CHALLAN_ALREADY_BILLED' } });

      orderId = orderId ?? (challan.purchase_order_register_id as string | null);
      parentLines = await this.parentLinesOf(ctx, 'purchase_challan_register', challanId, challan.stock_posted, true);
    }
    if (orderId) await this.linkedHeader(ctx, 'purchase_order_register', orderId, 'Purchase order');

    return { header: { purchase_challan_register_id: challanId ?? null, purchase_order_register_id: orderId }, parentLines };
  }

  protected extraHeader(ctx: PurchaseBuildContext, dto: Record<string, unknown>) {
    const due = new Date(`${ctx.docDate}T00:00:00Z`);

    due.setUTCDate(due.getUTCDate() + (ctx.supplier.acc_cred_period ?? 0));

    return { due_date: (dto.due_date as string | undefined) ?? due.toISOString().slice(0, 10) };
  }

  protected async beforeSave(ctx: PurchaseBuildContext, header: Record<string, unknown>) {
    if (header.due_date && (header.due_date as string) < ctx.docDate) this.fail('Due date cannot be before the bill date', 'INVALID_DUE_DATE');

    const [duplicate] = await this.sequelize.query<{ id: string }>(
      `SELECT id FROM purchasemgmt.purchase_invoice_register
        WHERE business_id = $1 AND account_master_id = $2 AND financial_year_id = $3 AND purchase_invoice_no = $4
          AND status <> 'cancelled' AND id IS DISTINCT FROM $5::uuid`,
      { bind: [ctx.auth.businessId, ctx.supplier.id, ctx.year.id, header.purchase_invoice_no, ctx.existingId], type: QueryTypes.SELECT, transaction: ctx.transaction },
    );

    if (duplicate) {
      throw new ConflictException({
        message: `Bill ${header.purchase_invoice_no as string} of this supplier is already entered for ${ctx.year.fy_label}`,
        details: { code: 'DUPLICATE_SUPPLIER_BILL', purchase_invoice_register_id: duplicate.id },
      });
    }
  }

  protected async stockPlan(header: PurchaseInvoiceRegisterModel, lines: PurchaseInvoiceRegisterDetailsModel[], transaction: Transaction): Promise<StockPlanLine[]> {
    let challanMovedStock = false;

    if (header.purchase_challan_register_id) {
      const [challan] = await this.sequelize.query<{ stock_posted: boolean }>(
        'SELECT stock_posted FROM purchasemgmt.purchase_challan_register WHERE business_id = $1 AND id = $2',
        { bind: [header.business_id, header.purchase_challan_register_id], type: QueryTypes.SELECT, transaction },
      );

      challanMovedStock = !!challan?.stock_posted;
    }

    return lines
      .filter((line) => !(challanMovedStock && line.purchase_challan_register_details_id))
      .map((line) => ({ line, direction: 1 as const }));
  }

  protected async assertLinksPostable(header: PurchaseInvoiceRegisterModel, transaction: Transaction) {
    for (const [reg, id, label] of [
      ['purchase_challan_register', header.purchase_challan_register_id, 'Purchase challan'],
      ['purchase_order_register', header.purchase_order_register_id, 'Purchase order'],
    ] as const) {
      if (!id) continue;

      const [row] = await this.sequelize.query<{ status: string }>(`SELECT status FROM purchasemgmt.${reg} WHERE business_id = $1 AND id = $2`, {
        bind: [header.business_id, id],
        type: QueryTypes.SELECT,
        transaction,
      });

      if (row?.status !== 'posted') this.fail(`${label} is no longer posted`, 'LINKED_DOCUMENT_NOT_POSTED');
    }
  }

  protected async assertNoDependents(header: PurchaseInvoiceRegisterModel, transaction: Transaction) {
    await this.assertNotReferenced(header, 'purchase_returns_register', 'purchase_invoice_register_id', 'purchase returns', transaction);
  }
}

