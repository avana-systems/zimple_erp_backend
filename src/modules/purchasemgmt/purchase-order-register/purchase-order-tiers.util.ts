import { Logger } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { D } from '../../../common/utils/money.util';
import { normaliseTiers, PricedTier, PriceTierError, PriceTierInput, writeItemTiers } from '../../inventorymgmt/item-price-tier/item-price-tier.util';

const logger = new Logger('PurchaseOrderTiers');

export interface AppliedOrderTiers {
  item_master_id: string;
  applied: boolean;
  /** Why the tiers were not written (they no longer fit the item's MRP, …). */
  reason: string | null;
}

/**
 * Writes the "Tier Pricing" planned on a purchase order to the items received against it (GRN or bill posted).
 * Each PO line's tiers are applied once (sale_price_tiers_applied_at); the last line of an item wins. Markdown tiers
 * keep their basis when the item MRP is the one they were priced on, otherwise they are written as the rates seen on
 * the order. Tiers that no longer pass the item rules (e.g. above a lower MRP) are skipped, never block the receipt.
 */
export async function applyOrderPriceTiers(
  sequelize: Sequelize,
  auth: BusinessAuthUser,
  orderId: string,
  receivedItemIds: string[],
  transaction: Transaction,
): Promise<AppliedOrderTiers[]> {
  if (!receivedItemIds.length) return [];

  const rows = await sequelize.query<{ id: string; item_master_id: string; sale_price_tiers: PricedTier[]; item_child_mrp: string | null; item_default_mrp: string | null }>(
    `SELECT d.id, d.item_master_id, d.sale_price_tiers, d.item_child_mrp, im.item_default_mrp
       FROM purchasemgmt.purchase_order_register_details d
       JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
      WHERE d.business_id = $1 AND d.purchase_order_register_id = $2 AND d.item_master_id = ANY($3::uuid[])
        AND d.sale_price_tiers IS NOT NULL AND d.sale_price_tiers_applied_at IS NULL
      ORDER BY d.line_no
      FOR UPDATE OF d`,
    { bind: [auth.businessId, orderId, [...new Set(receivedItemIds)]], type: QueryTypes.SELECT, transaction },
  );
  const byItem = new Map<string, (typeof rows)[number]>();

  for (const r of rows) byItem.set(r.item_master_id, r);

  const out: AppliedOrderTiers[] = [];

  for (const [itemId, line] of byItem) {
    const pricedOn = line.item_child_mrp ?? line.item_default_mrp;
    const sameMrp = !!line.item_default_mrp && !!pricedOn && D(line.item_default_mrp).eq(pricedOn);
    const input: PriceTierInput[] = line.sale_price_tiers.map((t) =>
      t.price_basis === 'markdown_pct' && !sameMrp
        ? { min_qty: t.min_qty, price_basis: 'sale_rate', sale_rate: t.sale_rate ?? undefined }
        : { min_qty: t.min_qty, price_basis: t.price_basis, sale_rate: t.sale_rate ?? undefined, markdown_pct: t.markdown_pct ?? undefined },
    );

    try {
      await writeItemTiers(sequelize, auth.businessId, auth.actorId, itemId, normaliseTiers(input, line.item_default_mrp), transaction);
      out.push({ item_master_id: itemId, applied: true, reason: null });
    } catch (error) {
      if (!(error instanceof PriceTierError)) throw error;
      logger.warn(`PO ${orderId}: tiers of item ${itemId} not applied: ${error.message}`);
      out.push({ item_master_id: itemId, applied: false, reason: error.message });
    }
  }

  // Marked even when skipped, so a later partial receipt does not retry stale tiers over the item's current ones.
  const ids = rows.map((l) => l.id);

  if (ids.length) {
    await sequelize.query('UPDATE purchasemgmt.purchase_order_register_details SET sale_price_tiers_applied_at = now() WHERE business_id = $1 AND id = ANY($2::uuid[])', {
      bind: [auth.businessId, ids],
      transaction,
    });
  }

  return out;
}
