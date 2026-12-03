import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { D, Decimal, qty } from '../../../common/utils/money.util';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { LinkResult, PurchaseBuildContext, PurchaseDocumentService, RegisterRepo, StockPlanLine } from '../purchase-document/purchase-document.service';
import { PURCHASE_RETURNS_REGISTER_CONFIG } from './purchase-returns-register.interface';
import { PurchaseReturnsRegisterDetailsModel, PurchaseReturnsRegisterModel } from './purchase-returns-register.model';

/**
 * Purchase returns / debit notes (SRD §3.4 D). Every line names the lot it takes out of stock (copied
 * from the invoice line when linked). Linked lines cannot return more than was billed (paid + free)
 * across all live returns. Posting issues the stock; the negative-stock policy applies.
 */
@Injectable()
export class PurchaseReturnsRegisterService extends PurchaseDocumentService<PurchaseReturnsRegisterModel, PurchaseReturnsRegisterDetailsModel> {
  protected readonly config = PURCHASE_RETURNS_REGISTER_CONFIG;
  protected readonly parentLineColumn = 'purchase_invoice_register_details_id';

  constructor(
    @InjectModel(PurchaseReturnsRegisterModel) headers: typeof PurchaseReturnsRegisterModel,
    @InjectModel(PurchaseReturnsRegisterDetailsModel) lines: typeof PurchaseReturnsRegisterDetailsModel,
    accounts: AccountsMasterService,
    context: PostingContextService,
    posting: StockPostingService,
    sequelize: Sequelize,
  ) {
    super(headers as unknown as RegisterRepo<PurchaseReturnsRegisterModel>, lines as unknown as RegisterRepo<PurchaseReturnsRegisterDetailsModel>, accounts, context, posting, sequelize);
  }

  protected async resolveLinks(ctx: PurchaseBuildContext, dto: Record<string, unknown>): Promise<LinkResult> {
    const invoiceId = dto.purchase_invoice_register_id as string | undefined;

    if (!invoiceId) return { header: { purchase_invoice_register_id: null }, parentLines: new Map() };

    await this.linkedHeader(ctx, 'purchase_invoice_register', invoiceId, 'Purchase invoice');

    // Invoice lines always carry their lot once posted, so returns copy it.
    return {
      header: { purchase_invoice_register_id: invoiceId },
      parentLines: await this.parentLinesOf(ctx, 'purchase_invoice_register', invoiceId, true, true),
    };
  }

  protected async beforeSave(ctx: PurchaseBuildContext, _header: Record<string, unknown>, lines: Record<string, unknown>[]) {
    const returning = new Map<string, Decimal>();

    for (const line of lines) {
      if (!line.item_child_barcode_id) {
        this.fail(`Line ${line.line_no as number}: item_child_barcode_id (the lot being returned) is required`, 'LOT_REQUIRED');
      }

      const parentId = line.purchase_invoice_register_details_id as string | null;

      if (parentId) {
        const units = D(line.item_child_qty as string).plus(line.item_child_free_qty as string);

        returning.set(parentId, (returning.get(parentId) ?? D(0)).plus(units));
      }
    }

    for (const [parentId, units] of returning) {
      const [row] = await this.sequelize.query<{ billed: string; returned: string }>(
        `SELECT d.item_child_qty + d.item_child_free_qty AS billed,
                COALESCE((SELECT sum(r.item_child_qty + r.item_child_free_qty)
                            FROM purchasemgmt.purchase_returns_register_details r
                            JOIN purchasemgmt.purchase_returns_register h ON h.business_id = r.business_id AND h.id = r.purchase_returns_register_id
                           WHERE r.business_id = d.business_id AND r.purchase_invoice_register_details_id = d.id
                             AND h.status <> 'cancelled' AND h.id IS DISTINCT FROM $3::uuid), 0) AS returned
           FROM purchasemgmt.purchase_invoice_register_details d
          WHERE d.business_id = $1 AND d.id = $2`,
        { bind: [ctx.auth.businessId, parentId, ctx.existingId], type: QueryTypes.SELECT, transaction: ctx.transaction },
      );
      const open = D(row.billed).minus(row.returned);

      if (units.gt(open)) {
        this.fail(`Return quantity ${qty(units)} exceeds the ${qty(open)} still returnable on the invoice line`, 'RETURN_EXCEEDS_BILLED', {
          purchase_invoice_register_details_id: parentId,
          returnable: qty(open),
        });
      }
    }
  }

  protected async stockPlan(_header: PurchaseReturnsRegisterModel, lines: PurchaseReturnsRegisterDetailsModel[]): Promise<StockPlanLine[]> {
    return lines.map((line) => ({ line, direction: -1 as const }));
  }

  protected async assertLinksPostable(header: PurchaseReturnsRegisterModel, transaction: Transaction) {
    if (!header.purchase_invoice_register_id) return;

    const [row] = await this.sequelize.query<{ status: string }>('SELECT status FROM purchasemgmt.purchase_invoice_register WHERE business_id = $1 AND id = $2', {
      bind: [header.business_id, header.purchase_invoice_register_id],
      type: QueryTypes.SELECT,
      transaction,
    });

    if (row?.status !== 'posted') this.fail('Purchase invoice is no longer posted', 'LINKED_DOCUMENT_NOT_POSTED');
  }
}
