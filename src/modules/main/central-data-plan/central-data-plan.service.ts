import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { CentralDataPlanModel } from './central-data-plan.model';

@Injectable()
export class CentralDataPlanService {
  constructor(@InjectModel(CentralDataPlanModel) private readonly planModel: typeof CentralDataPlanModel) {}

  /** Plans shown on the Subscription Plan Selection page. */
  listPublic(): Promise<CentralDataPlanModel[]> {
    return this.planModel.findAll({ where: { is_public: true, is_active: true }, order: [['sort_order', 'ASC']] });
  }

  async getActiveByCode(planCode: string): Promise<CentralDataPlanModel> {
    const plan = await this.planModel.findOne({ where: { plan_code: planCode, is_active: true } });

    if (!plan) throw new NotFoundException({ message: `Plan "${planCode}" not found`, details: { code: 'PLAN_NOT_FOUND' } });

    return plan;
  }
}
