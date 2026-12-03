import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { D, Decimal, qty } from '../../../common/utils/money.util';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { LinkResult, PurchaseBuildContext, PurchaseDocumentService, RegisterRepo, StockPlanLine } from '../purchase-document/purchase-document.service';
import { PURCHASE_CHALLAN_RETURN_REGISTER_CONFIG } from './purchase-challan-return-register.interface';
import { PurchaseChallanReturnRegisterDetailsModel, PurchaseChallanReturnRegisterModel } from './purchase-challan-return-register.model';

/**
 * Receipt note returns (SRD 4.10): goods sent back against a GRN before it is billed. When the GRN moved
 * stock, lines take its lots and stock goes out on posting; quantities are capped by what was received.
 * A GRN that is already billed must be returned through a purchase return instead.
 */
@Injectable()
export class PurchaseChallanReturnRegisterService extends PurchaseDocumentService<PurchaseChallanReturnRegisterModel, PurchaseChallanReturnRegisterDetailsModel> {
  protected readonly config = PURCHASE_CHALLAN_RETURN_REGISTER_CONFIG;
  protected readonly parentLineColumn = 'purchase_challan_register_details_id';

  constructor(
    @InjectModel(PurchaseChallanReturnRegisterModel) headers: typeof PurchaseChallanReturnRegisterModel,
    @InjectModel(PurchaseChallanReturnRegisterDetailsModel) lines: typeof PurchaseChallanReturnRegisterDetailsModel,
    accounts: AccountsMasterService,
    context: PostingContextService,
    posting: StockPostingService,
    sequelize: Sequelize,
  ) {
    super(
      headers as unknown as RegisterRepo<PurchaseChallanReturnRegisterModel>,
      lines as unknown as RegisterRepo<PurchaseChallanReturnRegisterDetailsModel>,
      accounts,
      context,
      posting,
      sequelize,
    );
  }

  protected async resolveLinks(ctx: PurchaseBuildContext, dto: Record<string, unknown>): Promise<LinkResult> {
    const challanId = dto.purchase_challan_register_id as string | undefined;

    if (!challanId) this.fail('purchase_challan_register_id (the GRN being returned against) is required', 'LINKED_DOCUMENT_REQUIRED');

    const challan = await this.linkedHeader(ctx, 'purchase_challan_register', challanId, 'Receipt note');
    const [billed] = await this.sequelize.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM purchasemgmt.purchase_invoice_register WHERE business_id = $1 AND purchase_challan_register_id = $2 AND status <> 'cancelled'`,
      { bind: [ctx.auth.businessId, challanId], type: QueryTypes.SELECT, transaction: ctx.transaction },
    );

    if (billed.n) this.fail('The receipt note is already billed; use a purchase return against the invoice', 'CHALLAN_ALREADY_BILLED');

    return {
      header: { purchase_challan_register_id: challanId },
      parentLines: await this.parentLinesOf(ctx, 'purchase_challan_register', challanId, challan.stock_posted, true),
    };
  }

  protected async beforeSave(ctx: PurchaseBuildContext, _header: Record<string, unknown>, lines: Record<string, unknown>[]) {
    const returning = new Map<string, Decimal>();

    for (const line of lines) {
      const parentId = line.purchase_challan_register_details_id as string | null;

      if (!parentId) this.fail(`Line ${line.line_no as number}: purchase_challan_register_details_id is required`, 'SOURCE_LINE_REQUIRED');
      returning.set(parentId, (returning.get(parentId) ?? D(0)).plus(D(line.item_child_qty as string).plus(line.item_child_free_qty as string)));
    }

    for (const [parentId, units] of returning) {
      const [row] = await this.sequelize.query<{ received: string; returned: string }>(
        `SELECT d.item_child_qty + d.item_child_free_qty AS received,
                COALESCE((SELECT sum(r.item_child_qty + r.item_child_free_qty) FROM purchasemgmt.purchase_challan_return_register_details r
                            JOIN purchasemgmt.purchase_challan_return_register h ON h.business_id = r.business_id AND h.id = r.purchase_challan_return_register_id
                           WHERE r.business_id = d.business_id AND r.purchase_challan_register_details_id = d.id AND h.status <> 'cancelled'
                             AND h.id IS DISTINCT FROM $3::uuid), 0) AS returned
           FROM purchasemgmt.purchase_challan_register_details d WHERE d.business_id = $1 AND d.id = $2`,
        { bind: [ctx.auth.businessId, parentId, ctx.existingId], type: QueryTypes.SELECT, transaction: ctx.transaction },
      );
      const open = D(row.received).minus(row.returned);

      if (units.gt(open)) {
        this.fail(`Return quantity ${qty(units)} exceeds the ${qty(open)} still returnable on the receipt note line`, 'RETURN_EXCEEDS_RECEIVED', { returnable: qty(open) });
      }
    }
  }

  /** Stock goes out only when the GRN itself moved stock. */
  protected async stockPlan(header: PurchaseChallanReturnRegisterModel, lines: PurchaseChallanReturnRegisterDetailsModel[], transaction: Transaction): Promise<StockPlanLine[]> {
    const [challan] = await this.sequelize.query<{ stock_posted: boolean }>(
      'SELECT stock_posted FROM purchasemgmt.purchase_challan_register WHERE business_id = $1 AND id = $2',
      { bind: [header.business_id, header.purchase_challan_register_id], type: QueryTypes.SELECT, transaction },
    );

    return challan?.stock_posted ? lines.map((line) => ({ line, direction: -1 as const })) : [];
  }

  protected async assertLinksPostable(header: PurchaseChallanReturnRegisterModel, transaction: Transaction) {
    const [row] = await this.sequelize.query<{ status: string }>('SELECT status FROM purchasemgmt.purchase_challan_register WHERE business_id = $1 AND id = $2', {
      bind: [header.business_id, header.purchase_challan_register_id],
      type: QueryTypes.SELECT,
      transaction,
    });

    if (row?.status !== 'posted') this.fail('Receipt note is no longer posted', 'LINKED_DOCUMENT_NOT_POSTED');
  }
}
