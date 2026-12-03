import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { D, qty } from '../../../common/utils/money.util';
import { ReorderLevelQueryDto, UpsertReorderLevelDto } from './item-reorder-level.dto';
import { ItemReorderLevelModel } from './item-reorder-level.model';

/** Reorder levels per item and location (drive reorder suggestions, SRD 4.12). */
@Injectable()
export class ItemReorderLevelService {
  constructor(
    @InjectModel(ItemReorderLevelModel) private readonly levels: typeof ItemReorderLevelModel,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string, q: ReorderLevelQueryDto) {
    return this.sequelize.query(
      `SELECT r.*, im.item_name FROM inventorymgmt.item_reorder_level r JOIN inventorymgmt.item_master im ON im.business_id = r.business_id AND im.id = r.item_master_id
        WHERE r.business_id = $1 AND ($2::uuid IS NULL OR r.location_master_id = $2) AND ($3::uuid IS NULL OR r.item_master_id = $3) ORDER BY im.item_name`,
      { bind: [businessId, q.location_master_id ?? null, q.item_master_id ?? null], type: QueryTypes.SELECT },
    );
  }

  async upsert(auth: BusinessAuthUser, dto: UpsertReorderLevelDto) {
    if (D(dto.min_qty).isNegative() || D(dto.reorder_qty).lte(0) || (dto.max_qty && D(dto.max_qty).lt(dto.min_qty))) {
      throw new BadRequestException({ message: 'Need min ≥ 0, reorder > 0 and max ≥ min', details: { code: 'INVALID_QTY' } });
    }

    const values = {
      min_qty: qty(dto.min_qty),
      reorder_qty: qty(dto.reorder_qty),
      max_qty: dto.max_qty ? qty(dto.max_qty) : null,
      preferred_supplier_id: dto.preferred_supplier_id ?? null,
      lead_time_days: dto.lead_time_days ?? 0,
    };
    const existing = await this.levels.findOne({ where: { business_id: auth.businessId, item_master_id: dto.item_master_id, location_master_id: dto.location_master_id } });

    if (existing) return existing.update({ ...values, updated_by: auth.actorId });

    return this.levels.create({ ...values, business_id: auth.businessId, item_master_id: dto.item_master_id, location_master_id: dto.location_master_id, created_by: auth.actorId });
  }

  async remove(auth: BusinessAuthUser, id: string) {
    const deleted = await this.levels.destroy({ where: { business_id: auth.businessId, id } });

    if (!deleted) throw new NotFoundException({ message: 'Reorder level not found', details: { code: 'REORDER_LEVEL_NOT_FOUND' } });

    return { id, deleted: true };
  }
}
