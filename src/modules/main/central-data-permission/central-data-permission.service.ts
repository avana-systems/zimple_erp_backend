import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { CentralDataPermissionModel } from './central-data-permission.model';

@Injectable()
export class CentralDataPermissionService {
  constructor(
    @InjectModel(CentralDataPermissionModel) private readonly permissionModel: typeof CentralDataPermissionModel,
  ) {}

  list(): Promise<CentralDataPermissionModel[]> {
    return this.permissionModel.findAll({ order: [['permission_module', 'ASC'], ['permission_code', 'ASC']] });
  }

  /** True when every code exists in the catalogue. */
  async allExist(codes: string[]): Promise<boolean> {
    if (codes.length === 0) return true;

    return (await this.permissionModel.count({ where: { permission_code: { [Op.in]: codes } } })) === new Set(codes).size;
  }
}
