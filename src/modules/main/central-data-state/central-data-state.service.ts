import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { CentralDataStateModel } from './central-data-state.model';

@Injectable()
export class CentralDataStateService {
  constructor(@InjectModel(CentralDataStateModel) private readonly stateModel: typeof CentralDataStateModel) {}

  list(): Promise<CentralDataStateModel[]> {
    return this.stateModel.findAll({ order: [['state_name', 'ASC']] });
  }

  findByCode(stateCode: string): Promise<CentralDataStateModel | null> {
    return this.stateModel.findByPk(stateCode);
  }

  async assertExists(stateCode: string): Promise<void> {
    if (!(await this.stateModel.findByPk(stateCode))) {
      throw new BadRequestException({ message: `Unknown state code "${stateCode}"`, details: { code: 'STATE_UNKNOWN' } });
    }
  }
}
