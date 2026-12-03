import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction } from 'sequelize';
import { CentralDataLocationTypeModel } from './central-data-location-type.model';

@Injectable()
export class CentralDataLocationTypeService {
  constructor(
    @InjectModel(CentralDataLocationTypeModel) private readonly typeModel: typeof CentralDataLocationTypeModel,
  ) {}

  listActive(transaction?: Transaction): Promise<CentralDataLocationTypeModel[]> {
    return this.typeModel.findAll({ where: { is_active: true }, order: [['location_type_code', 'ASC']], transaction });
  }
}
