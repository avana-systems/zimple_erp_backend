import { Transaction } from 'sequelize';
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { CentralDataStateModel } from './central-data-state.model';

@Injectable()
export class CentralDataStateService {
  constructor(@InjectModel(CentralDataStateModel) private readonly stateModel: typeof CentralDataStateModel) {}

  list(): Promise<CentralDataStateModel[]> {
    return this.stateModel.findAll({ order: [['state_name', 'ASC']] });
  }

  findByCode(stateCode: string, transaction?: Transaction): Promise<CentralDataStateModel | null> {
    return this.stateModel.findByPk(stateCode, { transaction });
  }

  /** Pass the caller's transaction when inside one: otherwise it waits for a second pool connection mid-transaction. */
  async assertExists(stateCode: string, transaction?: Transaction): Promise<void> {
    if (!(await this.stateModel.findByPk(stateCode, { transaction }))) {
      throw new BadRequestException({ message: `Unknown state code "${stateCode}"`, details: { code: 'STATE_UNKNOWN' } });
    }
  }
}
