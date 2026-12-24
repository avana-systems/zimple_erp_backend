import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { money } from '../../../common/utils/money.util';
import { ReplacePriceTiersDto } from './item-price-tier.dto';
import { loadTiers, normaliseTiers, PriceTierError, priceTier, writeItemTiers } from './item-price-tier.util';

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

  /** Replaces the tiers (rules: normaliseTiers). */
  async replace(auth: BusinessAuthUser, itemId: string, dto: ReplacePriceTiersDto) {
    await this.sequelize.transaction(async (t) => {
      const item = await this.item(auth.businessId, itemId, t, true);
      let rows;

      try {
        rows = normaliseTiers(dto.tiers, item.item_default_mrp);
      } catch (error) {
        if (!(error instanceof PriceTierError)) throw error;
        throw new BadRequestException({ message: error.message, details: { code: error.code, field: error.field, tier_no: error.tierNo } });
      }

      await writeItemTiers(this.sequelize, auth.businessId, auth.actorId, itemId, rows, t);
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
