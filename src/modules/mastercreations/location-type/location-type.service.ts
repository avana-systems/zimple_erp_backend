import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { CentralDataLocationTypeService } from '../../main/central-data-location-type/central-data-location-type.service';
import { CreateLocationTypeDto, UpdateLocationTypeDto } from './location-type.dto';
import { locationTag } from './location-type.interface';
import { LocationTypeModel } from './location-type.model';

@Injectable()
export class LocationTypeService {
  constructor(
    @InjectModel(LocationTypeModel) private readonly typeModel: typeof LocationTypeModel,
    private readonly centralTypes: CentralDataLocationTypeService,
    private readonly sequelize: Sequelize,
  ) {}

  /** Copies main.central_data_location_type into a new business (called at business registration). */
  async seedDefaults(businessId: string, actorId: string, transaction: Transaction): Promise<number> {
    const templates = await this.centralTypes.listActive(transaction);

    await this.typeModel.bulkCreate(
      templates.map((t, i) => ({
        business_id: businessId,
        location_type_code: i + 1,
        location_type_name: t.location_type_name,
        purpose: t.purpose,
        is_sale_permitted: t.is_sale_permitted,
        is_purchase_permitted: t.is_purchase_permitted,
        is_stock_permitted: t.is_stock_permitted,
        is_production_permitted: t.is_production_permitted,
        employee_limit: t.employee_limit,
        created_by: actorId,
      })),
      { transaction },
    );

    return templates.length;
  }

  list(businessId: string): Promise<LocationTypeModel[]> {
    return this.typeModel.findAll({ where: { business_id: businessId }, order: [['location_type_code', 'ASC']] });
  }

  /** "Location Type *" dropdown: each type with its badge and how many active locations use it. */
  async listWithUsage(businessId: string) {
    const [types, counts] = await Promise.all([
      this.list(businessId),
      this.sequelize.query<{ location_type_id: string; n: number }>(
        `SELECT location_type_id, count(*)::int AS n FROM mastercreations.location_master
          WHERE business_id = $1 AND is_active GROUP BY location_type_id`,
        { bind: [businessId], type: QueryTypes.SELECT },
      ),
    ]);
    const used = new Map(counts.map((c) => [c.location_type_id, c.n]));

    return types.map((t) => ({ ...t.toJSON(), location_tag: locationTag(t), active_locations: used.get(t.id) ?? 0 }));
  }

  async get(businessId: string, id: string, transaction?: Transaction): Promise<LocationTypeModel> {
    const type = await this.typeModel.findOne({ where: { business_id: businessId, id }, transaction });

    if (!type) throw new NotFoundException({ message: 'Location type not found', details: { code: 'LOCATION_TYPE_NOT_FOUND' } });

    return type;
  }

  findByName(businessId: string, name: string, transaction?: Transaction): Promise<LocationTypeModel | null> {
    return this.typeModel.findOne({ where: { business_id: businessId, location_type_name: name }, transaction });
  }

  create(auth: BusinessAuthUser, dto: CreateLocationTypeDto): Promise<LocationTypeModel> {
    return this.sequelize.transaction(async (transaction) => {
      await this.assertNameFree(auth.businessId, dto.location_type_name, null, transaction);

      return this.typeModel.create(
        {
          ...dto,
          employee_limit: this.limit(dto.employee_limit) ?? null,
          business_id: auth.businessId,
          location_type_code: await nextBusinessCode(
            this.sequelize, transaction, 'mastercreations.location_type', 'location_type_code', auth.businessId,
          ),
          created_by: auth.actorId,
        },
        { transaction },
      );
    });
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateLocationTypeDto): Promise<LocationTypeModel> {
    return this.sequelize.transaction(async (transaction) => {
      const type = await this.get(auth.businessId, id, transaction);

      if (dto.location_type_name !== undefined) await this.assertNameFree(auth.businessId, dto.location_type_name, id, transaction);

      return type.update(
        { ...dto, ...(dto.employee_limit !== undefined && { employee_limit: this.limit(dto.employee_limit) }), updated_by: auth.actorId },
        { transaction },
      );
    });
  }

  /** The screen's "Employee Limit" starts at 0, meaning no limit (the employee check treats null as unlimited). */
  private limit(value: number | undefined): number | null | undefined {
    return value === undefined ? undefined : value > 0 ? value : null;
  }

  /** Names are unique per business, case-insensitively (the DB constraint is case-sensitive). */
  private async assertNameFree(businessId: string, name: string, exceptId: string | null, transaction: Transaction) {
    const [other] = await this.sequelize.query<{ id: string; location_type_name: string }>(
      `SELECT id, location_type_name FROM mastercreations.location_type
        WHERE business_id = $1 AND lower(location_type_name) = lower($2) AND ($3::uuid IS NULL OR id <> $3::uuid)`,
      { bind: [businessId, name.trim(), exceptId], type: QueryTypes.SELECT, transaction },
    );

    if (other) {
      throw new ConflictException({
        message: `Location type "${other.location_type_name}" already exists`,
        details: { code: 'LOCATION_TYPE_NAME_TAKEN', field: 'location_type_name', existing_id: other.id },
      });
    }
  }
}
