import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { CounterMasterModel } from './counter-master.model';

@Injectable()
export class CounterMasterService extends BusinessMasterCrudService {
  protected readonly table = 'salesmgmt.counter_master' as const;
  protected readonly codeColumn = 'counter_master_code';
  protected readonly nameColumn = 'counter_name';
  protected readonly label = 'Counter';

  constructor(@InjectModel(CounterMasterModel) model: typeof CounterMasterModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
