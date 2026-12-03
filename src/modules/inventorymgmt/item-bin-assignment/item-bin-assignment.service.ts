import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { AssignBinDto, BinAssignmentQueryDto } from './item-bin-assignment.dto';
import { ItemBinAssignmentModel } from './item-bin-assignment.model';

/** Which bins an item is kept in at each location (SRD 5.32); one default bin per item and location. */
@Injectable()
export class ItemBinAssignmentService {
  constructor(
    @InjectModel(ItemBinAssignmentModel) private readonly assignments: typeof ItemBinAssignmentModel,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string, q: BinAssignmentQueryDto) {
    return this.sequelize.query(
      `SELECT a.*, im.item_name, b.bin_code, b.zone, b.aisle, b.rack, b.shelf, l.location_name
         FROM inventorymgmt.item_bin_assignment a
         JOIN inventorymgmt.item_master im ON im.business_id = a.business_id AND im.id = a.item_master_id
         JOIN inventorymgmt.bin_location b ON b.business_id = a.business_id AND b.id = a.bin_location_id
         JOIN mastercreations.location_master l ON l.business_id = a.business_id AND l.id = a.location_master_id
        WHERE a.business_id = $1 AND ($2::uuid IS NULL OR a.item_master_id = $2) AND ($3::uuid IS NULL OR a.location_master_id = $3) AND ($4::uuid IS NULL OR a.bin_location_id = $4)
        ORDER BY l.location_name, b.bin_code, im.item_name`,
      { bind: [businessId, q.item_master_id ?? null, q.location_master_id ?? null, q.bin_location_id ?? null], type: QueryTypes.SELECT },
    );
  }

  assign(auth: BusinessAuthUser, dto: AssignBinDto) {
    return this.sequelize.transaction(async (t) => {
      const [bin] = await this.sequelize.query<{ location_master_id: string; is_active: boolean }>(
        'SELECT location_master_id, is_active FROM inventorymgmt.bin_location WHERE business_id = $1 AND id = $2',
        { bind: [auth.businessId, dto.bin_location_id], type: QueryTypes.SELECT, transaction: t },
      );

      if (!bin?.is_active) throw new BadRequestException({ message: 'Bin not found or inactive', details: { code: 'BIN_INVALID' } });
      if (dto.is_default) {
        await this.assignments.update(
          { is_default: false },
          { where: { business_id: auth.businessId, item_master_id: dto.item_master_id, location_master_id: bin.location_master_id }, transaction: t },
        );
      }

      const existing = await this.assignments.findOne({ where: { business_id: auth.businessId, item_master_id: dto.item_master_id, bin_location_id: dto.bin_location_id }, transaction: t });

      if (existing) return existing.update({ is_default: dto.is_default ?? existing.is_default }, { transaction: t });

      return this.assignments.create(
        {
          business_id: auth.businessId,
          item_master_id: dto.item_master_id,
          location_master_id: bin.location_master_id,
          bin_location_id: dto.bin_location_id,
          is_default: dto.is_default ?? false,
          created_by: auth.actorId,
        },
        { transaction: t },
      );
    });
  }

  async remove(auth: BusinessAuthUser, id: string) {
    const deleted = await this.assignments.destroy({ where: { business_id: auth.businessId, id } });

    if (!deleted) throw new NotFoundException({ message: 'Bin assignment not found', details: { code: 'BIN_ASSIGNMENT_NOT_FOUND' } });

    return { id, deleted: true };
  }
}
