import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { todayIst } from '../../../common/utils/document-status.util';
import { money } from '../../../common/utils/money.util';
import { addDays } from '../../../common/utils/register.util';
import { PurchaseEntryService } from '../purchase-invoice-register/purchase-entry.service';
import { PurchaseOrderRegisterService } from '../purchase-order-register/purchase-order-register.service';
import { ReorderSuggestionService } from '../reorder-suggestion/reorder-suggestion.service';
import { PurchaseOrderContextQueryDto, ReorderLinesQueryDto } from './purchase-order-entry.dto';

/**
 * Read models of the New Purchase Order screen. Saving, preview ("PO Summary") and issuing (F10) are on
 * /purchase-orders; the supplier card and item lookups are the purchase entry ones, opened to order permissions.
 */
@Injectable()
export class PurchaseOrderEntryService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly entry: PurchaseEntryService,
    private readonly orders: PurchaseOrderRegisterService,
    private readonly reorder: ReorderSuggestionService,
  ) {}

  /**
   * Header around the grid: location + GSTIN, "FY 2024-25 (Q3)", "GSTN Active", GSP sync status, the user and role,
   * the next PO number (draft, not reserved), today's date and the location's order badges.
   */
  async context(auth: BusinessAuthUser, q: PurchaseOrderContextQueryDto) {
    const base = await this.entry.screenContext(auth, q.location_master_id, q.order_date ?? todayIst());
    const [badges] = await this.sequelize.query<{ drafts: number; pending_approval: number; open_orders: number; overdue_deliveries: number }>(
      `WITH open_po AS (
         SELECT o.id, o.expected_date FROM purchasemgmt.purchase_order_register o
          WHERE o.business_id = $1 AND o.location_master_id = $2 AND o.status = 'posted'
            AND NOT EXISTS (SELECT 1 FROM purchasemgmt.purchase_challan_register c WHERE c.business_id = o.business_id AND c.purchase_order_register_id = o.id AND c.status <> 'cancelled')
            AND NOT EXISTS (SELECT 1 FROM purchasemgmt.purchase_invoice_register i WHERE i.business_id = o.business_id AND i.purchase_order_register_id = o.id AND i.status <> 'cancelled'))
       SELECT (SELECT count(*)::int FROM purchasemgmt.purchase_order_register WHERE business_id = $1 AND location_master_id = $2 AND status = 'draft') AS drafts,
              (SELECT count(*)::int FROM purchasemgmt.purchase_approval_request r
                 JOIN purchasemgmt.purchase_order_register o ON o.business_id = r.business_id AND o.id = r.document_id
                WHERE r.business_id = $1 AND r.document_type = 'purchase_order' AND r.status = 'pending' AND o.location_master_id = $2) AS pending_approval,
              (SELECT count(*)::int FROM open_po) AS open_orders,
              (SELECT count(*)::int FROM open_po WHERE expected_date < $3::date) AS overdue_deliveries`,
      { bind: [auth.businessId, base.location.id, base.date], type: QueryTypes.SELECT },
    );
    const { date, ...shared } = base;

    return {
      order_date: date,
      ...shared,
      po_no: {
        /** Shown with "(Draft)": given when the order is saved; may move on if another order is saved first. */
        next_purchase_order_no: base.financial_year ? await this.orders.peekNo(auth.businessId, base.financial_year.id, base.financial_year.fy_label) : null,
        reserved: false,
      },
      badges,
    };
  }

  /** Supplier card of the order screen: the purchase entry card plus the supplier's open orders. */
  async supplierPanel(businessId: string, supplierId: string) {
    const panel = await this.entry.supplierPanel(businessId, supplierId);
    const [orders] = await this.sequelize.query<{ open_orders: number; open_amount: string; last_order: Record<string, unknown> | null }>(
      `SELECT count(*) FILTER (WHERE o.status = 'posted' AND NOT received)::int AS open_orders,
              COALESCE(sum(o.net_amount) FILTER (WHERE o.status = 'posted' AND NOT received), 0) AS open_amount,
              (SELECT json_build_object('id', l.id, 'purchase_order_no', l.purchase_order_no, 'purchase_order_date', l.purchase_order_date,
                                        'status', l.status, 'net_amount', l.net_amount::text)
                 FROM purchasemgmt.purchase_order_register l WHERE l.business_id = $1 AND l.account_master_id = $2 AND l.status <> 'cancelled'
                ORDER BY l.purchase_order_date DESC, l.purchase_order_register_code DESC LIMIT 1) AS last_order
         FROM (SELECT o.*, (EXISTS (SELECT 1 FROM purchasemgmt.purchase_challan_register c WHERE c.business_id = o.business_id AND c.purchase_order_register_id = o.id AND c.status <> 'cancelled')
                         OR EXISTS (SELECT 1 FROM purchasemgmt.purchase_invoice_register i WHERE i.business_id = o.business_id AND i.purchase_order_register_id = o.id AND i.status <> 'cancelled')) AS received
                 FROM purchasemgmt.purchase_order_register o WHERE o.business_id = $1 AND o.account_master_id = $2) o`,
      { bind: [businessId, supplierId], type: QueryTypes.SELECT },
    );

    return { ...panel, orders: { open_orders: orders.open_orders, open_amount: money(orders.open_amount), last_order: orders.last_order } };
  }

  /**
   * "Load Reorder Items": items at or below their reorder minimum as order lines — the purchase grid row (HSN, MRP,
   * GST, stock "45 Ltr (Low)", tiers) with the suggested quantity and a rate (the supplier's last, else anyone's last).
   * expected_date suggests the order date + the longest lead time of the loaded items.
   */
  async reorderLines(auth: BusinessAuthUser, q: ReorderLinesQueryDto) {
    const suggestions = await this.reorder.suggestions(auth.businessId, { location_master_id: q.location_master_id, account_master_id: q.account_master_id });

    if (!suggestions.length) return { lines: [], expected_date: null };

    const rows = await this.entry.itemRows(auth.businessId, q.account_master_id ?? null, q.location_master_id, suggestions.length, 'AND im.id = ANY($6::uuid[])', [
      suggestions.map((s) => s.item_master_id),
    ]);
    const byId = new Map(rows.map((r) => [r.item_master_id, r]));
    const lines = suggestions
      .filter((s) => byId.has(s.item_master_id))
      .map((s) => {
        const item = byId.get(s.item_master_id)!;

        return {
          item,
          suggestion: s,
          line: {
            item_master_id: s.item_master_id,
            item_barcode: item.item_barcode,
            item_child_qty: s.suggested_qty,
            item_child_purchase_rate: item.last_purchase?.item_child_purchase_rate ?? s.last_rate ?? item.last_rate_any_supplier,
            item_child_mrp: item.item_default_mrp,
            item_child_sales_rate: item.item_default_sales_rate,
            item_tax_master_id: item.item_tax_master_id,
          },
        };
      });
    const lead = Math.max(0, ...rows.map((r) => r.lead_time_days ?? 0));

    return { lines, expected_date: lead > 0 ? addDays(todayIst(), lead) : null };
  }
}
