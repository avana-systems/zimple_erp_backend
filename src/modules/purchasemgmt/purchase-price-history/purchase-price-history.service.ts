import { Injectable } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { PriceHistoryQueryDto } from './purchase-price-history.dto';

export interface LastPurchase {
  account_master_id: string;
  item_child_purchase_rate: string;
  purchase_invoice_date: string;
}

/** Purchase price history (SRD 4.16) from posted invoice lines. */
@Injectable()
export class PurchasePriceHistoryService {
  constructor(private readonly sequelize: Sequelize) {}

  list(businessId: string, q: PriceHistoryQueryDto) {
    const w = this.where(businessId, q);

    return sqlPage(
      this.sequelize,
      `SELECT h.id AS purchase_invoice_register_id, h.purchase_invoice_no, h.purchase_invoice_date, h.account_master_id, a.acc_name AS supplier_name,
              d.item_master_id, im.item_name, d.item_child_qty, d.item_child_free_qty, d.item_child_purchase_rate, d.discount_pct, d.gst_rate,
              round(d.taxable_value / NULLIF(d.item_child_qty + d.item_child_free_qty, 0), 4) AS landed_cost, d.item_child_mrp, d.item_child_sales_rate
         FROM purchasemgmt.purchase_invoice_register_details d
         JOIN purchasemgmt.purchase_invoice_register h ON h.business_id = d.business_id AND h.id = d.purchase_invoice_register_id
         JOIN accounts.accounts_master a ON a.business_id = h.business_id AND a.id = h.account_master_id
         JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
        WHERE ${w.sql}`,
      w.bind,
      'h.purchase_invoice_date DESC, h.purchase_invoice_register_code DESC',
      q.page,
      q.pageSize,
    );
  }

  /** Lowest / highest / average / last landed cost per supplier for an item. */
  summary(businessId: string, q: PriceHistoryQueryDto) {
    const w = this.where(businessId, q);

    return this.sequelize.query(
      `SELECT h.account_master_id, a.acc_name AS supplier_name, count(*)::int AS purchases, sum(d.item_child_qty) AS qty,
              min(d.item_child_purchase_rate) AS min_rate, max(d.item_child_purchase_rate) AS max_rate,
              round(sum(d.taxable_value) / NULLIF(sum(d.item_child_qty + d.item_child_free_qty), 0), 4) AS avg_landed_cost,
              (array_agg(d.item_child_purchase_rate ORDER BY h.purchase_invoice_date DESC, h.purchase_invoice_register_code DESC))[1] AS last_rate,
              max(h.purchase_invoice_date) AS last_purchased
         FROM purchasemgmt.purchase_invoice_register_details d
         JOIN purchasemgmt.purchase_invoice_register h ON h.business_id = d.business_id AND h.id = d.purchase_invoice_register_id
         JOIN accounts.accounts_master a ON a.business_id = h.business_id AND a.id = h.account_master_id
        WHERE ${w.sql}
        GROUP BY h.account_master_id, a.acc_name ORDER BY avg_landed_cost`,
      { bind: w.bind, type: QueryTypes.SELECT },
    );
  }

  /** Latest posted purchase of an item (optionally from one supplier) — used to price reorders and requisitions. */
  async last(businessId: string, itemId: string, supplierId?: string | null, transaction?: Transaction): Promise<LastPurchase | null> {
    const [row] = await this.sequelize.query<LastPurchase>(
      `SELECT h.account_master_id, d.item_child_purchase_rate, h.purchase_invoice_date
         FROM purchasemgmt.purchase_invoice_register_details d
         JOIN purchasemgmt.purchase_invoice_register h ON h.business_id = d.business_id AND h.id = d.purchase_invoice_register_id
        WHERE d.business_id = $1 AND d.item_master_id = $2 AND h.status = 'posted' AND ($3::uuid IS NULL OR h.account_master_id = $3)
        ORDER BY h.purchase_invoice_date DESC, h.purchase_invoice_register_code DESC LIMIT 1`,
      { bind: [businessId, itemId, supplierId ?? null], type: QueryTypes.SELECT, transaction },
    );

    return row ?? null;
  }

  private where(businessId: string, q: PriceHistoryQueryDto) {
    return new SqlWhere("d.business_id = $1 AND h.status = 'posted'", businessId)
      .add('d.item_master_id = ?', q.item_master_id)
      .add('h.account_master_id = ?', q.account_master_id)
      .add('h.purchase_invoice_date >= ?::date', q.from)
      .add('h.purchase_invoice_date <= ?::date', q.to);
  }
}
