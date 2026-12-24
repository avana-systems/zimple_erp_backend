import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { D, money } from '../../../common/utils/money.util';

export const PRICE_BASES = ['sale_rate', 'markdown_pct'] as const;
export type PriceBasis = (typeof PRICE_BASES)[number];

/** inventorymgmt.item_price_tier row ("Tier Pricing" T1, T2, …). */
export interface PriceTierRow {
  item_master_id: string;
  tier_no: number;
  min_qty: string;
  price_basis: PriceBasis;
  sale_rate: string | null;
  markdown_pct: string | null;
}

/** A tier as shown on screen: both the rate and the markdown off MRP, whichever it was priced by. */
export interface PricedTier {
  tier_no: number;
  label: string;
  min_qty: string;
  price_basis: PriceBasis;
  /** null when priced by markdown and no MRP is known. */
  sale_rate: string | null;
  /** null when priced by rate and no MRP is known. */
  markdown_pct: string | null;
}

/** Rate of a tier: its fixed rate, or MRP less the markdown (2 dp). null when a markdown tier has no MRP to work from. */
export function tierRate(tier: Pick<PriceTierRow, 'price_basis' | 'sale_rate' | 'markdown_pct'>, mrp: string | null | undefined): string | null {
  if (tier.price_basis === 'sale_rate') return tier.sale_rate ? money(tier.sale_rate) : null;
  if (!mrp || D(mrp).lte(0) || tier.markdown_pct === null) return null;

  return money(D(mrp).times(D(100).minus(tier.markdown_pct)).div(100));
}

/** Markdown % off MRP that a rate represents (1 dp, as on screen). */
export function markdownOf(rate: string | null, mrp: string | null | undefined): string | null {
  if (!rate || !mrp || D(mrp).lte(0)) return null;

  return D(mrp).minus(rate).div(mrp).times(100).toDecimalPlaces(1).toFixed(1);
}

export function priceTier(tier: PriceTierRow, mrp: string | null | undefined): PricedTier {
  const rate = tierRate(tier, mrp);

  return {
    tier_no: tier.tier_no,
    label: `T${tier.tier_no}`,
    min_qty: D(tier.min_qty).toFixed(3),
    price_basis: tier.price_basis,
    sale_rate: rate,
    markdown_pct: tier.price_basis === 'markdown_pct' ? D(tier.markdown_pct!).toFixed(1) : markdownOf(rate, mrp),
  };
}

/** The tier for a quantity: the highest min_qty not above it (tiers sorted by min_qty or not). */
export function pickTier<T extends Pick<PriceTierRow, 'min_qty'>>(tiers: T[], qty: string): T | null {
  let best: T | null = null;

  for (const t of tiers) if (D(t.min_qty).lte(qty) && (!best || D(t.min_qty).gt(best.min_qty))) best = t;

  return best;
}

/** A tier as sent by a screen (item master "Tier Pricing" or a purchase order line). */
export interface PriceTierInput {
  min_qty: string;
  price_basis: PriceBasis;
  sale_rate?: string;
  markdown_pct?: string;
}

/** A rejected tier: message, error code and the offending field (relative to the tier list). */
export class PriceTierError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly field: string,
    readonly tierNo: number,
  ) {
    super(message);
  }
}

/**
 * Validates and normalises tiers (sorted by quantity, numbered T1…). Rules: quantities strictly ascending and above
 * zero; a markdown tier needs an MRP; no rate above MRP; a tier's rate may not be above the one before it (bigger
 * quantity, same or lower price). Throws PriceTierError.
 */
export function normaliseTiers(tiers: PriceTierInput[], mrp: string | null | undefined): Omit<PriceTierRow, 'item_master_id'>[] {
  const sorted = [...tiers].sort((a, b) => D(a.min_qty).cmp(b.min_qty));
  const rows: Omit<PriceTierRow, 'item_master_id'>[] = [];
  let lastRate: string | null = null;

  for (const [i, tier] of sorted.entries()) {
    const fail = (message: string, code: string, f: string): never => {
      throw new PriceTierError(message, code, `tiers[${i}].${f}`, i + 1);
    };

    if (D(tier.min_qty).lte(0)) fail('Tier quantity must be greater than zero', 'INVALID_QTY', 'min_qty');
    if (i > 0 && D(tier.min_qty).eq(sorted[i - 1].min_qty)) fail(`Two tiers start at quantity ${tier.min_qty}`, 'TIER_DUPLICATE_QTY', 'min_qty');

    if (tier.price_basis === 'sale_rate') {
      if (!tier.sale_rate || D(tier.sale_rate).lte(0)) fail('Tier sale rate must be greater than zero', 'RATE_REQUIRED', 'sale_rate');
    } else {
      if (tier.markdown_pct === undefined || D(tier.markdown_pct).lt(0) || D(tier.markdown_pct).gte(100)) {
        fail('Markdown must be from 0 to below 100%', 'INVALID_MARKDOWN', 'markdown_pct');
      }
      if (!mrp || D(mrp).lte(0)) fail('Set the MRP to price tiers by markdown', 'MRP_REQUIRED', 'markdown_pct');
    }

    const row = {
      tier_no: i + 1,
      min_qty: D(tier.min_qty).toFixed(3),
      price_basis: tier.price_basis,
      sale_rate: tier.price_basis === 'sale_rate' ? money(tier.sale_rate!) : null,
      markdown_pct: tier.price_basis === 'markdown_pct' ? D(tier.markdown_pct!).toFixed(4) : null,
    };
    const rate = tierRate(row, mrp);

    if (rate && mrp && D(rate).gt(mrp)) fail(`T${i + 1} rate ${rate} is above MRP ${money(mrp)}`, 'ABOVE_MRP', 'sale_rate');
    if (rate && lastRate && D(rate).gt(lastRate)) fail(`T${i + 1} rate ${rate} is above T${i} (${lastRate}); larger quantities cannot cost more`, 'TIER_RATE_ORDER', 'sale_rate');
    lastRate = rate ?? lastRate;
    rows.push(row);
  }

  return rows;
}

/** Replaces all tiers of an item (inside the caller's transaction). Rows must already be normalised. */
export async function writeItemTiers(
  sequelize: Sequelize,
  businessId: string,
  actorId: string,
  itemId: string,
  rows: Omit<PriceTierRow, 'item_master_id'>[],
  transaction: Transaction,
): Promise<void> {
  await sequelize.query('DELETE FROM inventorymgmt.item_price_tier WHERE business_id = $1 AND item_master_id = $2', { bind: [businessId, itemId], transaction });

  for (const r of rows) {
    await sequelize.query(
      `INSERT INTO inventorymgmt.item_price_tier (business_id, item_master_id, tier_no, min_qty, price_basis, sale_rate, markdown_pct, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)`,
      { bind: [businessId, itemId, r.tier_no, r.min_qty, r.price_basis, r.sale_rate, r.markdown_pct, actorId], transaction },
    );
  }
}

/** Tiers of the given items, by item, in tier order. */
export async function loadTiers(sequelize: Sequelize, businessId: string, itemIds: string[], transaction?: Transaction): Promise<Map<string, PriceTierRow[]>> {
  const out = new Map<string, PriceTierRow[]>();

  if (!itemIds.length) return out;

  const rows = await sequelize.query<PriceTierRow>(
    `SELECT item_master_id, tier_no, min_qty, price_basis, sale_rate, markdown_pct FROM inventorymgmt.item_price_tier
      WHERE business_id = $1 AND item_master_id = ANY($2::uuid[]) ORDER BY item_master_id, min_qty`,
    { bind: [businessId, [...new Set(itemIds)]], type: QueryTypes.SELECT, transaction },
  );

  for (const r of rows) out.set(r.item_master_id, [...(out.get(r.item_master_id) ?? []), r]);

  return out;
}
