import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { D, money, qty } from '../../../common/utils/money.util';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { normaliseTiers, PriceTierError, priceTier, PriceTierInput } from '../../inventorymgmt/item-price-tier/item-price-tier.util';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { approvalStatus } from '../purchase-approval/purchase-approval.util';
import { ComputedDocument, DocumentDto, LinkResult, PurchaseBuildContext, PurchaseDocumentService, RegisterRepo } from '../purchase-document/purchase-document.service';
import { stockStatus } from '../purchase-document/stock-status.util';
import { orderLineBalances } from './purchase-order-fulfilment.util';
import { PreviewPurchaseOrderRegisterDto } from './purchase-order-register.dto';
import { PURCHASE_ORDER_REGISTER_CONFIG } from './purchase-order-register.interface';
import { PurchaseOrderRegisterDetailsModel, PurchaseOrderRegisterModel } from './purchase-order-register.model';

type Row = Record<string, unknown>;

/** "Net 30 Days" / "Immediate". */
export const paymentTermsLabel = (days: number) => (days > 0 ? `Net ${days} Days` : 'Immediate');

/** Grid facts of an order line's item: name, HSN, unit, stock at the ordering location and its reorder level. */
export interface OrderLineItemInfo {
  item_master_id: string;
  item_name: string;
  item_master_product_code: string | null;
  item_hsn: string | null;
  item_unit_name: string | null;
  item_default_mrp: string | null;
  item_default_sales_rate: string | null;
  stock_qty: string;
  reorder_min_qty: string | null;
  stock_status: 'out' | 'low' | 'ok';
  item_tier_count: number;
}

/**
 * Purchase orders (SRD §3.4 A). Posting ("Issue PO") approves the order; no stock moves.
 * Challans and invoices can then link to it. An order with live challans/invoices cannot be cancelled.
 *
 * Screen extras: payment terms (default: the supplier's credit period), per-line planned selling tiers (applied to the
 * item when stock against the order is received), and in preview / detail the input tax credit estimate, the approval
 * badge, item stock with reorder status, and checks on rates.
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

  protected extraHeader(ctx: PurchaseBuildContext, dto: Row) {
    const expected = (dto.expected_date as string | undefined) ?? null;

    if (expected && expected < ctx.docDate) this.fail('Expected delivery cannot be before the order date', 'INVALID_EXPECTED_DATE');

    const days = (dto.payment_terms_days as number | undefined) ?? ctx.supplier.acc_cred_period ?? 0;

    return {
      expected_date: expected,
      payment_terms_days: days,
      payment_terms: ((dto.payment_terms as string | undefined)?.trim() || null) ?? paymentTermsLabel(days),
    };
  }

  /** Adds each line's planned selling tiers (validated against the line MRP, else the item MRP). */
  protected async compute(auth: BusinessAuthUser, existingId: string | null, dto: DocumentDto, transaction: Transaction): Promise<ComputedDocument> {
    const doc = await super.compute(auth, existingId, dto, transaction);
    const lines = dto.lines as unknown as { item_master_id: string; sale_price_tiers?: PriceTierInput[] }[];
    const itemMrp = await this.itemMrps(auth.businessId, lines.filter((l) => l.sale_price_tiers?.length).map((l) => l.item_master_id), transaction);

    for (const [i, line] of lines.entries()) {
      const row = doc.lineRows[i];

      if (line.sale_price_tiers === undefined) {
        row.sale_price_tiers = null;
        continue;
      }

      const mrp = (row.item_child_mrp as string | null) ?? itemMrp.get(line.item_master_id) ?? null;
      let tiers;

      try {
        tiers = normaliseTiers(line.sale_price_tiers, mrp).map((t) => priceTier({ ...t, item_master_id: line.item_master_id }, mrp));
      } catch (error) {
        if (!(error instanceof PriceTierError)) throw error;
        this.fail(`Line ${i + 1}: ${error.message}`, error.code, { line_no: i + 1, field: `lines[${i}].sale_price_${error.field}`, tier_no: error.tierNo });
      }

      row.sale_price_tiers = tiers;

      // The base tier (from quantity 1) is the line's sale rate when none was typed.
      const base = tiers.find((t) => D(t.min_qty).lte(1));

      if (!row.item_child_sales_rate && base?.sale_rate) row.item_child_sales_rate = base.sale_rate;
    }

    return doc;
  }

  protected async assertNoDependents(header: PurchaseOrderRegisterModel, transaction: Transaction) {
    await this.assertNotReferenced(header, 'purchase_challan_register', 'purchase_order_register_id', 'purchase challans', transaction);
    await this.assertNotReferenced(header, 'purchase_invoice_register', 'purchase_order_register_id', 'purchase invoices', transaction);
  }

  /** Live "PO Summary" (POST /purchase-orders/preview). */
  previewOrder(auth: BusinessAuthUser, dto: PreviewPurchaseOrderRegisterDto, existingId?: string) {
    return this.preview(auth, dto as unknown as Parameters<typeof this.preview>[1], existingId ?? null);
  }

  protected async previewExtras(doc: ComputedDocument): Promise<Row> {
    const { ctx, headerRow, lineRows } = doc;
    const businessId = ctx.auth.businessId;
    const [approval, items] = await Promise.all([
      approvalStatus(this.sequelize, businessId, 'purchase_order', ctx.existingId, headerRow.net_amount as string, ctx.transaction),
      this.lineItems(businessId, ctx.location.id, lineRows.map((r) => r.item_master_id as string), ctx.transaction),
    ]);
    const warnings: { code: string; message: string; line_no?: number }[] = [];

    if (!ctx.supplier.acc_gstin) warnings.push({ code: 'SUPPLIER_UNREGISTERED', message: 'Supplier has no GSTIN: no input tax credit on this order' });
    if (approval.required && approval.state !== 'approved') {
      warnings.push({ code: 'APPROVAL_REQUIRED', message: `Orders of ₹${money(approval.rule!.min_amount)} and above need approval before they are issued` });
    }

    for (const row of lineRows) {
      const lineNo = row.line_no as number;
      const mrp = row.item_child_mrp as string | null;
      const sale = row.item_child_sales_rate as string | null;
      const units = D(row.item_child_qty as string).plus(row.item_child_free_qty as string);
      const cost = units.isZero() ? D(row.item_child_purchase_rate as string) : D(row.taxable_value as string).div(units);

      if (mrp && D(row.item_child_purchase_rate as string).gt(mrp)) warnings.push({ code: 'RATE_ABOVE_MRP', message: `Line ${lineNo}: purchase rate is above MRP ₹${mrp}`, line_no: lineNo });
      if (mrp && sale && D(sale).gt(mrp)) warnings.push({ code: 'SALE_RATE_ABOVE_MRP', message: `Line ${lineNo}: sale rate ₹${sale} is above MRP ₹${mrp}`, line_no: lineNo });
      if (sale && D(sale).lt(cost)) warnings.push({ code: 'SALE_BELOW_COST', message: `Line ${lineNo}: sale rate ₹${sale} is below cost ₹${money(cost)}`, line_no: lineNo });

      for (const t of (row.sale_price_tiers as { label: string; sale_rate: string | null }[] | null) ?? []) {
        if (t.sale_rate && D(t.sale_rate).lt(cost)) warnings.push({ code: 'TIER_BELOW_COST', message: `Line ${lineNo}: ${t.label} ₹${t.sale_rate} is below cost ₹${money(cost)}`, line_no: lineNo });
      }
    }

    return {
      supplier_gstin: ctx.supplier.acc_gstin,
      itc: this.itc(headerRow, !!ctx.supplier.acc_gstin),
      approval,
      items,
      lines: lineRows.map((r) => ({ ...r, margin: this.margin(r) })),
      warnings,
    };
  }

  protected async detailExtras(header: PurchaseOrderRegisterModel, lines: PurchaseOrderRegisterDetailsModel[]): Promise<Row> {
    const [approval, items] = await Promise.all([
      approvalStatus(this.sequelize, header.business_id, 'purchase_order', header.id, header.net_amount),
      this.lineItems(header.business_id, header.location_master_id, lines.map((l) => l.item_master_id)),
    ]);

    // Delivery / billing progress per line (posted GRNs and bills), once the order is issued.
    const fulfilment = header.status === 'posted' ? await orderLineBalances(this.sequelize, header.business_id, header.id, { postedOnly: true }) : null;

    return { itc: this.itc(header.toJSON() as unknown as Row, !!header.supplier_gstin), approval, items, fulfilment };
  }

  /** "Estimated ITC": GST on the order the business can claim (none from an unregistered supplier). */
  private itc(h: Row, registered: boolean) {
    const parts = { cgst: D(h.cgst_amount as string), sgst: D(h.sgst_amount as string), igst: D(h.igst_amount as string), cess: D(h.cess_amount as string) };
    const total = parts.cgst.plus(parts.sgst).plus(parts.igst).plus(parts.cess);

    return {
      eligible: registered,
      cgst_amount: money(registered ? parts.cgst : 0),
      sgst_amount: money(registered ? parts.sgst : 0),
      igst_amount: money(registered ? parts.igst : 0),
      cess_amount: money(registered ? parts.cess : 0),
      estimated_itc: money(registered ? total : 0),
      /** Net cost after ITC: what the order really costs the business. */
      net_of_itc: money(D(h.net_amount as string).minus(registered ? total : 0)),
    };
  }

  /** Margin on the line's sale rate over landed cost per unit (taxable value spread over paid + free units). */
  private margin(r: Row) {
    const sale = r.item_child_sales_rate as string | null;
    const units = D(r.item_child_qty as string).plus(r.item_child_free_qty as string);

    if (!sale || units.isZero()) return null;

    const cost = D(r.taxable_value as string).div(units);

    return { unit_cost: money(cost), amount: money(D(sale).minus(cost)), pct: D(sale).gt(0) ? D(sale).minus(cost).div(sale).times(100).toFixed(2) : null };
  }

  private async itemMrps(businessId: string, itemIds: string[], transaction?: Transaction) {
    if (!itemIds.length) return new Map<string, string | null>();

    const rows = await this.sequelize.query<{ id: string; item_default_mrp: string | null }>(
      'SELECT id, item_default_mrp FROM inventorymgmt.item_master WHERE business_id = $1 AND id = ANY($2::uuid[])',
      { bind: [businessId, [...new Set(itemIds)]], type: QueryTypes.SELECT, transaction },
    );

    return new Map(rows.map((r) => [r.id, r.item_default_mrp]));
  }

  /** Name, HSN, unit, stock at the location and reorder status of each item on the order ("45 Ltr (Low)"). */
  async lineItems(businessId: string, locationId: string, itemIds: string[], transaction?: Transaction): Promise<OrderLineItemInfo[]> {
    if (!itemIds.length) return [];

    const rows = await this.sequelize.query<Omit<OrderLineItemInfo, 'stock_status'>>(
      `SELECT im.id AS item_master_id, im.item_name, im.item_master_product_code, h.item_hsn, u.item_unit_name, im.item_default_mrp, im.item_default_sales_rate,
              COALESCE((SELECT sum(sr.item_qty) FROM inventorymgmt.stock_register sr
                         WHERE sr.business_id = im.business_id AND sr.item_master_id = im.id AND sr.location_master_id = $3), 0) AS stock_qty,
              rl.min_qty AS reorder_min_qty,
              (SELECT count(*)::int FROM inventorymgmt.item_price_tier pt WHERE pt.business_id = im.business_id AND pt.item_master_id = im.id) AS item_tier_count
         FROM inventorymgmt.item_master im
         LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
         LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
         LEFT JOIN inventorymgmt.item_reorder_level rl ON rl.business_id = im.business_id AND rl.item_master_id = im.id AND rl.location_master_id = $3
        WHERE im.business_id = $1 AND im.id = ANY($2::uuid[])`,
      { bind: [businessId, [...new Set(itemIds)], locationId], type: QueryTypes.SELECT, transaction },
    );

    return rows.map((r) => ({ ...r, stock_qty: qty(r.stock_qty), stock_status: stockStatus(r.stock_qty, r.reorder_min_qty) }));
  }
}
