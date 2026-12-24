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
