import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { CompanyModel } from './company.model';

@Injectable()
export class CompanyService extends BusinessMasterCrudService {
  protected readonly table = 'inventorymgmt.company' as const;
  protected readonly codeColumn = 'company_code';
  protected readonly nameColumn = 'company_name';
  protected readonly label = 'Company';

  constructor(@InjectModel(CompanyModel) model: typeof CompanyModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
