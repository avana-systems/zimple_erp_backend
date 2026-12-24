import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { D, money, qty } from '../../../common/utils/money.util';
import { ReplacePriceTiersDto } from './item-price-tier.dto';
import { loadTiers, PriceTierRow, priceTier, tierRate } from './item-price-tier.util';

const bad = (message: string, code: string, extra: Record<string, unknown> = {}) => new BadRequestException({ message, details: { code, ...extra } });

/** "Tier Pricing" of an item: quantity breaks priced by rate or by markdown off MRP. */
@Injectable()
export class ItemPriceTierService {
  constructor(private readonly sequelize: Sequelize) {}

  async get(businessId: string, itemId: string, transaction?: Transaction) {
    const item = await this.item(businessId, itemId, transaction);
    const tiers = (await loadTiers(this.sequelize, businessId, [itemId], transaction)).get(itemId) ?? [];

    return {
      item_master_id: item.id,
      item_name: item.item_name,
      mrp: item.item_default_mrp ? money(item.item_default_mrp) : null,
      default_sale_rate: item.item_default_sales_rate ? money(item.item_default_sales_rate) : null,
      tiers: tiers.map((t) => priceTier(t, item.item_default_mrp)),
    };
  }

  /**
   * Replaces the tiers. Rules: quantities strictly ascending and above zero; a markdown tier needs an item MRP;
   * a tier's rate may not be above the one before it (bigger quantity, same or lower price).
   */
  async replace(auth: BusinessAuthUser, itemId: string, dto: ReplacePriceTiersDto) {
    await this.sequelize.transaction(async (t) => {
      const item = await this.item(auth.businessId, itemId, t, true);
      const sorted = [...dto.tiers].sort((a, b) => D(a.min_qty).cmp(b.min_qty));
      const rows: Omit<PriceTierRow, 'item_master_id'>[] = [];
      let lastRate: string | null = null;

      for (const [i, tier] of sorted.entries()) {
        const field = (f: string) => ({ field: `tiers[${i}].${f}`, tier_no: i + 1 });

        if (D(tier.min_qty).lte(0)) throw bad('Tier quantity must be greater than zero', 'INVALID_QTY', field('min_qty'));
        if (i > 0 && D(tier.min_qty).eq(sorted[i - 1].min_qty)) throw bad(`Two tiers start at quantity ${tier.min_qty}`, 'TIER_DUPLICATE_QTY', field('min_qty'));

        if (tier.price_basis === 'sale_rate') {
          if (!tier.sale_rate || D(tier.sale_rate).lte(0)) throw bad('Tier sale rate must be greater than zero', 'RATE_REQUIRED', field('sale_rate'));
        } else {
          if (tier.markdown_pct === undefined || D(tier.markdown_pct).lt(0) || D(tier.markdown_pct).gte(100)) {
            throw bad('Markdown must be from 0 to below 100%', 'INVALID_MARKDOWN', field('markdown_pct'));
          }
          if (!item.item_default_mrp || D(item.item_default_mrp).lte(0)) throw bad('Set the item MRP to price tiers by markdown', 'MRP_REQUIRED', field('markdown_pct'));
        }

        const row = {
          tier_no: i + 1,
          min_qty: qty(tier.min_qty),
          price_basis: tier.price_basis,
          sale_rate: tier.price_basis === 'sale_rate' ? money(tier.sale_rate) : null,
          markdown_pct: tier.price_basis === 'markdown_pct' ? D(tier.markdown_pct!).toFixed(4) : null,
        };
        const rate = tierRate(row, item.item_default_mrp);

        if (rate && item.item_default_mrp && D(rate).gt(item.item_default_mrp)) throw bad(`T${i + 1} rate ${rate} is above MRP ${money(item.item_default_mrp)}`, 'ABOVE_MRP', field('sale_rate'));
        if (rate && lastRate && D(rate).gt(lastRate)) throw bad(`T${i + 1} rate ${rate} is above T${i} (${lastRate}); larger quantities cannot cost more`, 'TIER_RATE_ORDER', field('sale_rate'));
        lastRate = rate ?? lastRate;
        rows.push(row);
      }

      await this.sequelize.query('DELETE FROM inventorymgmt.item_price_tier WHERE business_id = $1 AND item_master_id = $2', { bind: [auth.businessId, itemId], transaction: t });

      for (const r of rows) {
        await this.sequelize.query(
          `INSERT INTO inventorymgmt.item_price_tier (business_id, item_master_id, tier_no, min_qty, price_basis, sale_rate, markdown_pct, created_by, updated_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)`,
          { bind: [auth.businessId, itemId, r.tier_no, r.min_qty, r.price_basis, r.sale_rate, r.markdown_pct, auth.actorId], transaction: t },
        );
      }
    });

    return this.get(auth.businessId, itemId);
  }

  private async item(businessId: string, id: string, transaction?: Transaction, lock = false) {
    const [row] = await this.sequelize.query<{ id: string; item_name: string; item_default_mrp: string | null; item_default_sales_rate: string | null }>(
      `SELECT id, item_name, item_default_mrp, item_default_sales_rate FROM inventorymgmt.item_master WHERE business_id = $1 AND id = $2${lock ? ' FOR UPDATE' : ''}`,
      { bind: [businessId, id], type: QueryTypes.SELECT, transaction },
    );

    if (!row) throw new NotFoundException({ message: 'Item not found', details: { code: 'ITEM_NOT_FOUND' } });

    return row;
  }
}
