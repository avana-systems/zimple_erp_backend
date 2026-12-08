import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { CentralDataLocationTypeService } from '../../main/central-data-location-type/central-data-location-type.service';
import { CreateLocationTypeDto, UpdateLocationTypeDto } from './location-type.dto';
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

  async get(businessId: string, id: string, transaction?: Transaction): Promise<LocationTypeModel> {
    const type = await this.typeModel.findOne({ where: { business_id: businessId, id }, transaction });

    if (!type) throw new NotFoundException({ message: 'Location type not found', details: { code: 'LOCATION_TYPE_NOT_FOUND' } });

    return type;
  }

  findByName(businessId: string, name: string, transaction?: Transaction): Promise<LocationTypeModel | null> {
    return this.typeModel.findOne({ where: { business_id: businessId, location_type_name: name }, transaction });
  }

  create(auth: BusinessAuthUser, dto: CreateLocationTypeDto): Promise<LocationTypeModel> {
    return this.sequelize.transaction(async (transaction) =>
      this.typeModel.create(
        {
          ...dto,
          business_id: auth.businessId,
          location_type_code: await nextBusinessCode(
            this.sequelize, transaction, 'mastercreations.location_type', 'location_type_code', auth.businessId,
          ),
          created_by: auth.actorId,
        },
        { transaction },
      ),
    );
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateLocationTypeDto): Promise<LocationTypeModel> {
    const type = await this.get(auth.businessId, id);

    return type.update({ ...dto, updated_by: auth.actorId });
  }
}
