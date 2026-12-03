import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { SalesContextService } from '../sales-document/sales-context.service';
import { SALES_SETTING_EDITABLE, UpdateSalesSettingDto } from './sales-setting.dto';

/** POS / sales settings of the business (one row). */
@Injectable()
export class SalesSettingService {
  constructor(
    private readonly sales: SalesContextService,
    private readonly sequelize: Sequelize,
  ) {}

  get(businessId: string) {
    return this.sales.settings(businessId);
  }

  async update(auth: BusinessAuthUser, dto: UpdateSalesSettingDto) {
    await this.sales.settings(auth.businessId);

    const sets: string[] = [];
    const bind: unknown[] = [auth.businessId, auth.actorId];

    for (const key of SALES_SETTING_EDITABLE) {
      if (dto[key] !== undefined) {
        bind.push(dto[key]);
        sets.push(`${key} = $${bind.length}`);
      }
    }
    if (sets.length) {
      await this.sequelize.query(`UPDATE salesmgmt.sales_setting SET ${sets.join(', ')}, updated_by = $2, updated_at = now(), version = version + 1 WHERE business_id = $1`, {
        bind,
        type: QueryTypes.UPDATE,
      });
    }

    return this.sales.settings(auth.businessId);
  }
}
