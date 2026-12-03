import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { SalesTypeModel } from './sales-type.model';

@Injectable()
export class SalesTypeService extends BusinessMasterCrudService {
  protected readonly table = 'salesmgmt.sales_type' as const;
  protected readonly codeColumn = 'sales_type_code';
  protected readonly nameColumn = 'sales_type_name';
  protected readonly label = 'Sales type';

  constructor(@InjectModel(SalesTypeModel) model: typeof SalesTypeModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
