import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { D, Decimal, qty } from '../../../common/utils/money.util';

/** A PO line with what has been received / billed against it. Quantities are paid (billed) quantities; free qty is apart. */
export interface OrderLineBalance {
  purchase_order_register_details_id: string;
  line_no: number;
  item_master_id: string;
  ordered_qty: string;
  received_qty: string;
  billed_qty: string;
  /** ordered − received, never negative. */
  balance_qty: string;
}

/**
 * Received / billed quantity per line of a purchase order.
 *  - Received: GRN lines linked to the PO line, then GRN lines of the order not linked to a line and bills of the order
 *    made without a GRN, spread over the order's lines of the same item in line order.
 *  - Billed: bill lines of the order, spread the same way.
 * `postedOnly` counts posted documents only (the register's fulfilment); otherwise drafts count too, so a balance does not
 * offer what a draft GRN already takes (Receive Balance, over-receipt check). `excludeChallanId` leaves out the GRN being edited.
 */
export async function orderLineBalances(
  sequelize: Sequelize,
  businessId: string,
  orderId: string,
  opts: { postedOnly?: boolean; excludeChallanId?: string | null; transaction?: Transaction } = {},
): Promise<OrderLineBalance[]> {
  const statuses = opts.postedOnly ? ['posted'] : ['draft', 'posted'];
  const bind = [businessId, orderId, statuses, opts.excludeChallanId ?? null];
  const q = <T extends object>(sql: string, args: unknown[] = bind) => sequelize.query<T>(sql, { bind: args, type: QueryTypes.SELECT, transaction: opts.transaction });

  const [lines, linked, unlinked, billed] = await Promise.all([
    q<{ id: string; line_no: number; item_master_id: string; item_child_qty: string }>(
      `SELECT id, line_no, item_master_id, item_child_qty FROM purchasemgmt.purchase_order_register_details
        WHERE business_id = $1 AND purchase_order_register_id = $2 ORDER BY line_no`,
      [businessId, orderId],
    ),
    q<{ line_id: string; qty: string }>(
      `SELECT cd.purchase_order_register_details_id AS line_id, sum(cd.item_child_qty) AS qty
         FROM purchasemgmt.purchase_challan_register_details cd
         JOIN purchasemgmt.purchase_challan_register c ON c.business_id = cd.business_id AND c.id = cd.purchase_challan_register_id
        WHERE c.business_id = $1 AND c.purchase_order_register_id = $2 AND c.status = ANY($3::text[]) AND c.id IS DISTINCT FROM $4::uuid
          AND cd.purchase_order_register_details_id IS NOT NULL
        GROUP BY 1`,
    ),
    q<{ item_master_id: string; qty: string }>(
      `SELECT item_master_id, sum(qty) AS qty FROM (
         SELECT cd.item_master_id, cd.item_child_qty AS qty
           FROM purchasemgmt.purchase_challan_register_details cd
           JOIN purchasemgmt.purchase_challan_register c ON c.business_id = cd.business_id AND c.id = cd.purchase_challan_register_id
          WHERE c.business_id = $1 AND c.purchase_order_register_id = $2 AND c.status = ANY($3::text[]) AND c.id IS DISTINCT FROM $4::uuid
            AND cd.purchase_order_register_details_id IS NULL
         UNION ALL
         SELECT idt.item_master_id, idt.item_child_qty
           FROM purchasemgmt.purchase_invoice_register_details idt
           JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = idt.business_id AND i.id = idt.purchase_invoice_register_id
          WHERE i.business_id = $1 AND i.purchase_order_register_id = $2 AND i.status = ANY($3::text[]) AND i.purchase_challan_register_id IS NULL) x
       GROUP BY 1`,
    ),
    q<{ item_master_id: string; qty: string }>(
      `SELECT idt.item_master_id, sum(idt.item_child_qty) AS qty
         FROM purchasemgmt.purchase_invoice_register_details idt
         JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = idt.business_id AND i.id = idt.purchase_invoice_register_id
        WHERE i.business_id = $1 AND i.purchase_order_register_id = $2 AND i.status = ANY($3::text[])
        GROUP BY 1`,
      [businessId, orderId, statuses],
    ),
  ]);

  const linkedBy = new Map(linked.map((r) => [r.line_id, D(r.qty)]));
  const spareRecv = new Map(unlinked.map((r) => [r.item_master_id, D(r.qty)]));
  const spareBill = new Map(billed.map((r) => [r.item_master_id, D(r.qty)]));
  const take = (pool: Map<string, Decimal>, item: string, room: Decimal) => {
    const have = pool.get(item) ?? new Decimal(0);
    const used = Decimal.max(0, Decimal.min(have, room));

    pool.set(item, have.minus(used));

    return used;
  };

  return lines.map((l) => {
    const ordered = D(l.item_child_qty);
    let received = linkedBy.get(l.id) ?? new Decimal(0);

    received = received.plus(take(spareRecv, l.item_master_id, ordered.minus(received)));

    const bill = take(spareBill, l.item_master_id, ordered);

    return {
      purchase_order_register_details_id: l.id,
      line_no: l.line_no,
      item_master_id: l.item_master_id,
      ordered_qty: qty(ordered),
      received_qty: qty(received),
      billed_qty: qty(bill),
      balance_qty: qty(Decimal.max(0, ordered.minus(received))),
    };
  });
}
