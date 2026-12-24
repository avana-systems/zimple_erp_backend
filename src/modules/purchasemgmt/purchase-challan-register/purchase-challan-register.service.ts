import { Injectable } from '@nestjs/common';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { D } from '../../../common/utils/money.util';
import { LinkResult, PurchaseBuildContext, PurchaseDocumentService, RegisterRepo, StockPlanLine } from '../purchase-document/purchase-document.service';
import { orderLineBalances } from '../purchase-order-register/purchase-order-fulfilment.util';
import { applyOrderPriceTiers } from '../purchase-order-register/purchase-order-tiers.util';
import { PURCHASE_CHALLAN_REGISTER_CONFIG } from './purchase-challan-register.interface';
import { PurchaseChallanRegisterDetailsModel, PurchaseChallanRegisterModel } from './purchase-challan-register.model';

/**
 * Purchase challans / goods receipt notes (SRD §3.4 B). Stock moves on posting only when the business
 * receives stock at delivery (business_master.stock_posting_point = 'delivery'); otherwise the invoice
 * that bills the challan moves it.
 */
@Injectable()
export class PurchaseChallanRegisterService extends PurchaseDocumentService<PurchaseChallanRegisterModel, PurchaseChallanRegisterDetailsModel> {
  protected readonly config = PURCHASE_CHALLAN_REGISTER_CONFIG;
  protected readonly parentLineColumn = 'purchase_order_register_details_id';

  constructor(
    @InjectModel(PurchaseChallanRegisterModel) headers: typeof PurchaseChallanRegisterModel,
    @InjectModel(PurchaseChallanRegisterDetailsModel) lines: typeof PurchaseChallanRegisterDetailsModel,
    accounts: AccountsMasterService,
    context: PostingContextService,
    posting: StockPostingService,
    sequelize: Sequelize,
  ) {
    super(headers as unknown as RegisterRepo<PurchaseChallanRegisterModel>, lines as unknown as RegisterRepo<PurchaseChallanRegisterDetailsModel>, accounts, context, posting, sequelize);
  }

  protected async resolveLinks(ctx: PurchaseBuildContext, dto: Record<string, unknown>): Promise<LinkResult> {
    const orderId = dto.purchase_order_register_id as string | undefined;

    if (!orderId) return { header: { purchase_order_register_id: null }, parentLines: new Map() };

    await this.linkedHeader(ctx, 'purchase_order_register', orderId, 'Purchase order');

    return {
      header: { purchase_order_register_id: orderId },
      parentLines: await this.parentLinesOf(ctx, 'purchase_order_register', orderId, false, false),
    };
  }

  protected async stockPlan(header: PurchaseChallanRegisterModel, lines: PurchaseChallanRegisterDetailsModel[], transaction: Transaction): Promise<StockPlanLine[]> {
    const [business] = await this.sequelize.query<{ stock_posting_point: string }>(
      'SELECT stock_posting_point FROM mastercreations.business_master WHERE id = $1',
      { bind: [header.business_id], type: QueryTypes.SELECT, transaction },
    );

    return business?.stock_posting_point === 'delivery' ? lines.map((line) => ({ line, direction: 1 as const })) : [];
  }

  /**
   * No over-receipt: lines linked to a PO line may together (with other live GRNs of the order) take at most the ordered
   * quantity. Free quantity is not counted. Lines not linked to a PO line are not checked.
   */
  protected async beforeSave(ctx: PurchaseBuildContext, header: Record<string, unknown>, lines: Record<string, unknown>[]) {
    const orderId = header.purchase_order_register_id as string | null;

    if (!orderId) return;

    const wanted = new Map<string, { qty: ReturnType<typeof D>; lineNo: number }>();

    for (const l of lines) {
      const id = l.purchase_order_register_details_id as string | null;

      if (!id) continue;
      wanted.set(id, { qty: (wanted.get(id)?.qty ?? D(0)).plus(l.item_child_qty as string), lineNo: wanted.get(id)?.lineNo ?? (l.line_no as number) });
    }
    if (!wanted.size) return;

    const balances = await orderLineBalances(this.sequelize, ctx.auth.businessId, orderId, { excludeChallanId: ctx.existingId, transaction: ctx.transaction });

    for (const b of balances) {
      const w = wanted.get(b.purchase_order_register_details_id);

      if (w && w.qty.gt(b.balance_qty)) {
        this.fail(`Line ${w.lineNo}: receiving ${w.qty.toFixed(3)} but only ${b.balance_qty} of ${b.ordered_qty} ordered is still to receive`, 'OVER_RECEIPT', {
          line_no: w.lineNo,
          ordered_qty: b.ordered_qty,
          received_qty: b.received_qty,
          balance_qty: b.balance_qty,
        });
      }
    }
  }

  /** Goods arrived against an order: the selling tiers planned on the order go to the items. */
  protected async afterPost(auth: BusinessAuthUser, header: PurchaseChallanRegisterModel, transaction: Transaction) {
    if (!header.purchase_order_register_id) return;

    const lines = await this.sequelize.query<{ item_master_id: string }>(
      'SELECT DISTINCT item_master_id FROM purchasemgmt.purchase_challan_register_details WHERE business_id = $1 AND purchase_challan_register_id = $2',
      { bind: [header.business_id, header.id], type: QueryTypes.SELECT, transaction },
    );

    await applyOrderPriceTiers(this.sequelize, auth, header.purchase_order_register_id, lines.map((l) => l.item_master_id), transaction);
  }

  protected async assertLinksPostable(header: PurchaseChallanRegisterModel, transaction: Transaction) {
    if (header.purchase_order_register_id) await this.assertPosted('purchase_order_register', header, header.purchase_order_register_id, 'Purchase order', transaction);
  }

  protected async assertNoDependents(header: PurchaseChallanRegisterModel, transaction: Transaction) {
    await this.assertNotReferenced(header, 'purchase_invoice_register', 'purchase_challan_register_id', 'purchase invoice', transaction);
    await this.assertNotReferenced(header, 'purchase_challan_return_register', 'purchase_challan_register_id', 'receipt note returns', transaction);
  }

  private async assertPosted(reg: string, header: PurchaseChallanRegisterModel, id: string, label: string, transaction: Transaction) {
    const [row] = await this.sequelize.query<{ status: string }>(`SELECT status FROM purchasemgmt.${reg} WHERE business_id = $1 AND id = $2`, {
      bind: [header.business_id, id],
      type: QueryTypes.SELECT,
      transaction,
    });

    if (row?.status !== 'posted') this.fail(`${label} is no longer posted`, 'LINKED_DOCUMENT_NOT_POSTED');
  }
}
