import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { PaginationResponse } from '../../../common/dto/pagination-response.dto';
import { D, Decimal, money, qty } from '../../../common/utils/money.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { ConsignmentQueryDto, ItemLotQueryDto, StockItemSummaryQueryDto, StockLedgerQueryDto, StockOnHandQueryDto, StockValuationQueryDto } from './stock-register.dto';

/** Read side of the stock engine: on-hand by lot, by item, the ledger and the lots. */
@Injectable()
export class StockRegisterService {
  constructor(private readonly sequelize: Sequelize) {}

  /** On-hand per lot and location, with item and lot details (SRD stock enquiry). */
  onHand(businessId: string, query: StockOnHandQueryDto) {
    const where = ['r.business_id = $1'];
    const bind: unknown[] = [businessId];
    const add = (sql: string, value: unknown) => {
      bind.push(value);
      where.push(sql.replace('?', `$${bind.length}`));
    };

    if (query.location_master_id) add('r.location_master_id = ?', query.location_master_id);
    if (query.item_master_id) add('r.item_master_id = ?', query.item_master_id);
    if (query.in_stock_only) where.push('r.item_qty <> 0');
    if (query.expiring_before) add('c.expiry_date <= ?::date', query.expiring_before);
    if (query.search) {
      bind.push(`%${query.search}%`);
      const n = `$${bind.length}`;
      where.push(`(im.item_name ILIKE ${n} OR im.item_master_product_code ILIKE ${n} OR c.item_child_barcode ILIKE ${n})`);
    }

    return this.page(
      `SELECT r.id, r.location_master_id, l.location_name, r.item_master_id, im.item_master_code, im.item_name,
              r.item_child_barcode_id, c.item_child_barcode, c.batch_no, c.expiry_date,
              r.item_qty, r.item_pur_rate, r.item_mrp, r.item_sale_rate, round(r.item_qty * r.item_pur_rate, 2) AS stock_value,
              r.last_movement_at
         FROM inventorymgmt.stock_register r
         JOIN inventorymgmt.item_master im ON im.business_id = r.business_id AND im.id = r.item_master_id
         JOIN inventorymgmt.item_child_barcode c ON c.business_id = r.business_id AND c.id = r.item_child_barcode_id
         JOIN mastercreations.location_master l ON l.business_id = r.business_id AND l.id = r.location_master_id
        WHERE ${where.join(' AND ')}`,
      'im.item_name, c.item_child_barcode, l.location_name',
      bind,
      query,
    );
  }

  /** Quantity and value per item (all lots), optionally for one location. */
  itemSummary(businessId: string, query: StockItemSummaryQueryDto) {
    const bind: unknown[] = [businessId];
    const where = ['r.business_id = $1'];

    if (query.location_master_id) {
      bind.push(query.location_master_id);
      where.push(`r.location_master_id = $${bind.length}`);
    }
    if (query.search) {
      bind.push(`%${query.search}%`);
      where.push(`(im.item_name ILIKE $${bind.length} OR im.item_master_product_code ILIKE $${bind.length})`);
    }

    return this.page(
      `SELECT r.item_master_id, im.item_master_code, im.item_name, im.item_master_product_code,
              sum(r.item_qty) AS item_qty, round(sum(r.item_qty * r.item_pur_rate), 2) AS stock_value,
              count(*) FILTER (WHERE r.item_qty <> 0)::int AS lots_in_stock
         FROM inventorymgmt.stock_register r
         JOIN inventorymgmt.item_master im ON im.business_id = r.business_id AND im.id = r.item_master_id
        WHERE ${where.join(' AND ')}
        GROUP BY r.item_master_id, im.item_master_code, im.item_name, im.item_master_product_code`,
      'im.item_name',
      bind,
      query,
    );
  }

  /** Stock ledger rows, newest first. */
  ledger(businessId: string, query: StockLedgerQueryDto) {
    const bind: unknown[] = [businessId];
    const where = ['s.business_id = $1'];
    const filters: [keyof StockLedgerQueryDto, string][] = [
      ['location_master_id', 's.location_master_id = ?'],
      ['item_master_id', 's.item_master_id = ?'],
      ['item_child_barcode_id', 's.item_child_barcode_id = ?'],
      ['source_doc_type', 's.source_doc_type = ?'],
      ['source_doc_id', 's.source_doc_id = ?'],
      ['from', 's.movement_date >= ?::date'],
      ['to', 's.movement_date <= ?::date'],
    ];

    for (const [key, sql] of filters) {
      if (query[key] !== undefined) {
        bind.push(query[key]);
        where.push(sql.replace('?', `$${bind.length}`));
      }
    }

    return this.page(
      `SELECT s.id, s.posted_at, s.movement_date, s.location_master_id, s.item_master_id, im.item_name,
              s.item_child_barcode_id, c.item_child_barcode, s.qty, s.unit_cost, s.value, s.balance_qty,
              s.movement_type, s.source_doc_type, s.source_doc_id, s.source_line_id, s.reverses_id, s.created_by
         FROM inventorymgmt.stock_ledger s
         JOIN inventorymgmt.item_master im ON im.business_id = s.business_id AND im.id = s.item_master_id
         JOIN inventorymgmt.item_child_barcode c ON c.business_id = s.business_id AND c.id = s.item_child_barcode_id
        WHERE ${where.join(' AND ')}`,
      's.posted_at DESC, s.id DESC',
      bind,
      query,
    );
  }

  /** Lots (child barcodes) with their total on hand. */
  lots(businessId: string, query: ItemLotQueryDto) {
    const bind: unknown[] = [businessId];
    let filter = '';

    if (query.item_master_id) {
      bind.push(query.item_master_id);
      filter = 'AND c.item_master_id = $2';
    }

    return this.page(
      `SELECT c.id, c.item_child_barcode, c.item_master_id, im.item_name, c.item_child_purchase_rate, c.item_child_mrp,
              c.item_child_sales_rate, c.batch_no, c.mfg_date, c.expiry_date, c.accounts_master_id, c.source_doc_type, c.created_at,
              COALESCE((SELECT sum(r.item_qty) FROM inventorymgmt.stock_register r WHERE r.business_id = c.business_id AND r.item_child_barcode_id = c.id), 0) AS on_hand
         FROM inventorymgmt.item_child_barcode c
         JOIN inventorymgmt.item_master im ON im.business_id = c.business_id AND im.id = c.item_master_id
        WHERE c.business_id = $1 ${filter}`,
      'c.created_at DESC, c.item_child_barcode',
      bind,
      query,
    );
  }

  /**
   * Stock valuation as of a date (SRD 5.29) from the ledger: by lot cost, moving weighted average or FIFO layers.
   */
  async valuation(businessId: string, q: StockValuationQueryDto) {
    const asOf = q.as_of ?? todayIst();
    const method = q.method ?? 'lot';
    const rows = await this.sequelize.query<{ item_master_id: string; item_name: string; item_child_barcode_id: string; qty: string; unit_cost: string }>(
      `SELECT l.item_master_id, im.item_name, l.item_child_barcode_id, l.qty, l.unit_cost
         FROM inventorymgmt.stock_ledger l JOIN inventorymgmt.item_master im ON im.business_id = l.business_id AND im.id = l.item_master_id
        WHERE l.business_id = $1 AND l.movement_date <= $2::date AND ($3::uuid IS NULL OR l.location_master_id = $3) AND ($4::uuid IS NULL OR l.item_master_id = $4)
        ORDER BY l.item_master_id, l.posted_at, l.id`,
      { bind: [businessId, asOf, q.location_master_id ?? null, q.item_master_id ?? null], type: QueryTypes.SELECT },
    );
    const items = new Map<string, { item_name: string; rows: typeof rows }>();

    for (const r of rows) {
      const entry = items.get(r.item_master_id) ?? { item_name: r.item_name, rows: [] };

      entry.rows.push(r);
      items.set(r.item_master_id, entry);
    }

    const result = [...items.entries()].map(([itemId, { item_name, rows: moves }]) => {
      let quantity = new Decimal(0);
      let value = new Decimal(0);

      if (method === 'lot') {
        const lots = new Map<string, { qty: Decimal; cost: string }>();

        for (const m of moves) {
          const lot = lots.get(m.item_child_barcode_id) ?? { qty: new Decimal(0), cost: m.unit_cost };

          lot.qty = lot.qty.plus(m.qty);
          lots.set(m.item_child_barcode_id, lot);
        }
        for (const lot of lots.values()) {
          quantity = quantity.plus(lot.qty);
          value = value.plus(lot.qty.times(lot.cost));
        }
      } else if (method === 'weighted_average') {
        let avg = new Decimal(0);

        for (const m of moves) {
          const mq = D(m.qty);

          if (mq.gt(0)) {
            const total = quantity.plus(mq);

            avg = total.gt(0) ? quantity.times(avg).plus(mq.times(m.unit_cost)).div(total) : D(m.unit_cost);
            quantity = total;
          } else {
            quantity = quantity.plus(mq);
          }
        }
        value = quantity.times(avg);
      } else {
        const layers: { qty: Decimal; cost: Decimal }[] = [];

        for (const m of moves) {
          let mq = D(m.qty);

          if (mq.gt(0)) layers.push({ qty: mq, cost: D(m.unit_cost) });
          else {
            mq = mq.neg();
            while (mq.gt(0) && layers.length) {
              const take = Decimal.min(mq, layers[0].qty);

              layers[0].qty = layers[0].qty.minus(take);
              mq = mq.minus(take);
              if (layers[0].qty.lte(0)) layers.shift();
            }
          }
        }
        for (const l of layers) {
          quantity = quantity.plus(l.qty);
          value = value.plus(l.qty.times(l.cost));
        }
      }

      return { item_master_id: itemId, item_name, qty: qty(quantity), value: money(value), unit_cost: quantity.gt(0) ? value.div(quantity).toFixed(4) : '0.0000' };
    });

    const nonZero = result.filter((r) => !D(r.qty).isZero());

    return {
      as_of: asOf,
      method,
      location_master_id: q.location_master_id ?? null,
      total_value: money(nonZero.reduce((acc, r) => acc.plus(r.value), new Decimal(0))),
      items: nonZero,
    };
  }

  /** Consignment / supplier-attributed stock (SRD 5.35): on hand and sold quantity per supplier lot, with the cost owed for sales. */
  consignment(businessId: string, q: ConsignmentQueryDto) {
    return this.sequelize.query(
      `SELECT c.accounts_master_id, a.acc_name AS supplier_name, c.item_master_id, im.item_name, c.id AS item_child_barcode_id, c.item_child_barcode,
              c.item_child_purchase_rate AS unit_cost,
              COALESCE((SELECT sum(r.item_qty) FROM inventorymgmt.stock_register r WHERE r.business_id = c.business_id AND r.item_child_barcode_id = c.id
                         AND ($3::uuid IS NULL OR r.location_master_id = $3)), 0) AS on_hand,
              COALESCE((SELECT -sum(l.qty) FROM inventorymgmt.stock_ledger l WHERE l.business_id = c.business_id AND l.item_child_barcode_id = c.id
                         AND l.movement_type IN ('sale', 'sales_return', 'delivery_out') AND ($3::uuid IS NULL OR l.location_master_id = $3)), 0) AS sold_qty,
              round(COALESCE((SELECT -sum(l.qty) FROM inventorymgmt.stock_ledger l WHERE l.business_id = c.business_id AND l.item_child_barcode_id = c.id
                               AND l.movement_type IN ('sale', 'sales_return', 'delivery_out') AND ($3::uuid IS NULL OR l.location_master_id = $3)), 0) * c.item_child_purchase_rate, 2) AS payable_for_sold
         FROM inventorymgmt.item_child_barcode c
         JOIN inventorymgmt.item_master im ON im.business_id = c.business_id AND im.id = c.item_master_id
         LEFT JOIN accounts.accounts_master a ON a.business_id = c.business_id AND a.id = c.accounts_master_id
        WHERE c.business_id = $1 AND c.is_consignment AND ($2::uuid IS NULL OR c.accounts_master_id = $2)
        ORDER BY a.acc_name, im.item_name, c.item_child_barcode`,
      { bind: [businessId, q.account_master_id ?? null, q.location_master_id ?? null], type: QueryTypes.SELECT },
    );
  }

  private async page<T extends object>(sql: string, orderBy: string, bind: unknown[], q: { page: number; pageSize: number }) {
    const [{ total }] = await this.sequelize.query<{ total: number }>(`SELECT count(*)::int AS total FROM (${sql}) t`, {
      bind,
      type: QueryTypes.SELECT,
    });
    const rows = await this.sequelize.query<T>(`${sql} ORDER BY ${orderBy} LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`, {
      bind,
      type: QueryTypes.SELECT,
    });

    return PaginationResponse.of(rows, total, q.page, q.pageSize);
  }
}
