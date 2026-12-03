import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { SalesAgentMasterModel } from './sales-agent-master.model';

@Injectable()
export class SalesAgentMasterService extends BusinessMasterCrudService {
  protected readonly table = 'salesmgmt.sales_agent_master' as const;
  protected readonly codeColumn = 'sales_agent_master_code';
  protected readonly nameColumn = 'sales_agent_name';
  protected readonly label = 'Sales agent';

  constructor(@InjectModel(SalesAgentMasterModel) model: typeof SalesAgentMasterModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
