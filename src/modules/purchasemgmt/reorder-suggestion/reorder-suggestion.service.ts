import { BadRequestException, Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, qty } from '../../../common/utils/money.util';
import { PurchaseOrderRegisterService } from '../purchase-order-register/purchase-order-register.service';
import { CreateReorderPurchaseOrdersDto, ReorderPickDto, ReorderSuggestionQueryDto } from './reorder-suggestion.dto';

export interface ReorderSuggestion {
  item_master_id: string;
  item_name: string;
  min_qty: string;
  reorder_qty: string;
  max_qty: string | null;
  on_hand: string;
  reserved: string;
  on_order: string;
  available: string;
  avg_daily_sales: string;
  days_of_cover: string | null;
  suggested_qty: string;
  supplier_id: string | null;
  supplier_name: string | null;
  last_rate: string | null;
}

/**
 * Reorder suggestions (SRD 4.12): items whose available stock (on hand − reserved + on order) is at or below
 * the minimum, with the quantity to bring them back to max (or by the reorder quantity) and a supplier.
 */
@Injectable()
export class ReorderSuggestionService {
  constructor(
    private readonly orders: PurchaseOrderRegisterService,
    private readonly sequelize: Sequelize,
  ) {}

  async suggestions(businessId: string, q: ReorderSuggestionQueryDto): Promise<ReorderSuggestion[]> {
    const rows = await this.sequelize.query<Omit<ReorderSuggestion, 'available' | 'suggested_qty' | 'days_of_cover'>>(
      `WITH last_buy AS (
         SELECT DISTINCT ON (d.item_master_id) d.item_master_id, h.account_master_id, d.item_child_purchase_rate
           FROM purchasemgmt.purchase_invoice_register_details d
           JOIN purchasemgmt.purchase_invoice_register h ON h.business_id = d.business_id AND h.id = d.purchase_invoice_register_id
          WHERE d.business_id = $1 AND h.status = 'posted'
          ORDER BY d.item_master_id, h.purchase_invoice_date DESC, h.purchase_invoice_register_code DESC)
       SELECT r.item_master_id, im.item_name, r.min_qty, r.reorder_qty, r.max_qty,
              COALESCE((SELECT sum(s.item_qty) FROM inventorymgmt.stock_register s WHERE s.business_id = r.business_id AND s.item_master_id = r.item_master_id AND s.location_master_id = r.location_master_id), 0) AS on_hand,
              COALESCE((SELECT sum(x.reserved_qty - x.fulfilled_qty) FROM inventorymgmt.stock_reservation x
                         WHERE x.business_id = r.business_id AND x.item_master_id = r.item_master_id AND x.location_master_id = r.location_master_id AND x.status = 'active'), 0) AS reserved,
              COALESCE((SELECT sum(pd.item_child_qty + pd.item_child_free_qty) FROM purchasemgmt.purchase_order_register_details pd
                          JOIN purchasemgmt.purchase_order_register po ON po.business_id = pd.business_id AND po.id = pd.purchase_order_register_id
                         WHERE pd.business_id = r.business_id AND pd.item_master_id = r.item_master_id AND po.location_master_id = r.location_master_id AND po.status = 'posted'
                           AND NOT EXISTS (SELECT 1 FROM purchasemgmt.purchase_challan_register c WHERE c.business_id = po.business_id AND c.purchase_order_register_id = po.id AND c.status <> 'cancelled')
                           AND NOT EXISTS (SELECT 1 FROM purchasemgmt.purchase_invoice_register i WHERE i.business_id = po.business_id AND i.purchase_order_register_id = po.id AND i.status <> 'cancelled')), 0) AS on_order,
              round(COALESCE((SELECT -sum(l.qty) FROM inventorymgmt.stock_ledger l WHERE l.business_id = r.business_id AND l.item_master_id = r.item_master_id
                                AND l.location_master_id = r.location_master_id AND l.movement_type = 'sale' AND l.movement_date > CURRENT_DATE - 30), 0) / 30.0, 3) AS avg_daily_sales,
              COALESCE(r.preferred_supplier_id, lb.account_master_id) AS supplier_id, a.acc_name AS supplier_name, lb.item_child_purchase_rate AS last_rate
         FROM inventorymgmt.item_reorder_level r
         JOIN inventorymgmt.item_master im ON im.business_id = r.business_id AND im.id = r.item_master_id AND im.is_active
         LEFT JOIN last_buy lb ON lb.item_master_id = r.item_master_id
         LEFT JOIN accounts.accounts_master a ON a.business_id = r.business_id AND a.id = COALESCE(r.preferred_supplier_id, lb.account_master_id)
        WHERE r.business_id = $1 AND r.location_master_id = $2
        ORDER BY im.item_name`,
      { bind: [businessId, q.location_master_id], type: QueryTypes.SELECT },
    );

    return rows
      .map((r) => {
        const available = D(r.on_hand).minus(r.reserved).plus(r.on_order);
        const target = r.max_qty ? D(r.max_qty) : D(r.min_qty).plus(r.reorder_qty);
        const suggested = Decimal.max(D(r.reorder_qty), target.minus(available));
        const daily = D(r.avg_daily_sales);

        return {
          ...r,
          on_hand: qty(r.on_hand),
          reserved: qty(r.reserved),
          on_order: qty(r.on_order),
          available: qty(available),
          days_of_cover: daily.gt(0) ? available.div(daily).toFixed(1) : null,
          suggested_qty: qty(suggested),
          due: available.lte(r.min_qty),
        };
      })
      .filter((r) => r.due && (!q.account_master_id || r.supplier_id === q.account_master_id))
      .map(({ due: _due, ...r }) => r);
  }

  /** Draft purchase orders (one per supplier) from the suggestions. */
  async createOrders(auth: BusinessAuthUser, dto: CreateReorderPurchaseOrdersDto) {
    const suggestions = await this.suggestions(auth.businessId, { location_master_id: dto.location_master_id });
    const picks: ReorderPickDto[] = dto.items ?? suggestions.map((s) => ({ item_master_id: s.item_master_id }));
    const bySupplier = new Map<string, { item_master_id: string; item_child_qty: string; item_child_purchase_rate: string }[]>();

    for (const pick of picks) {
      const s = suggestions.find((x) => x.item_master_id === pick.item_master_id);
      const supplier = pick.account_master_id ?? s?.supplier_id;
      const units = pick.qty ?? s?.suggested_qty;

      if (!supplier) throw new BadRequestException({ message: `No supplier known for item ${pick.item_master_id}`, details: { code: 'SUPPLIER_REQUIRED', item_master_id: pick.item_master_id } });
      if (!units) throw new BadRequestException({ message: `Item ${pick.item_master_id} is not due; send qty`, details: { code: 'QTY_REQUIRED' } });
      if (!s?.last_rate) throw new BadRequestException({ message: `No purchase rate known for item ${pick.item_master_id}`, details: { code: 'RATE_REQUIRED' } });

      bySupplier.set(supplier, [...(bySupplier.get(supplier) ?? []), { item_master_id: pick.item_master_id, item_child_qty: units, item_child_purchase_rate: s.last_rate }]);
    }

    const created = [];

    for (const [supplier, lines] of bySupplier) {
      const po = await this.orders.create(auth, {
        location_master_id: dto.location_master_id,
        account_master_id: supplier,
        purchase_order_date: dto.purchase_order_date ?? todayIst(),
        remarks: 'Reorder suggestion',
        lines,
      } as never);

      created.push({ purchase_order_register_id: po.id, purchase_order_no: (po as Record<string, unknown>).purchase_order_no, account_master_id: supplier, lines: lines.length });
    }

    return { purchase_orders: created };
  }
}
