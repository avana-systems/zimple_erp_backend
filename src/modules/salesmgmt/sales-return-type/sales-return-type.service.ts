import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { SalesReturnTypeModel } from './sales-return-type.model';

@Injectable()
export class SalesReturnTypeService extends BusinessMasterCrudService {
  protected readonly table = 'salesmgmt.sales_return_type' as const;
  protected readonly codeColumn = 'sales_return_type_code';
  protected readonly nameColumn = 'sales_return_type_name';
  protected readonly label = 'Sales return type';

  constructor(@InjectModel(SalesReturnTypeModel) model: typeof SalesReturnTypeModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
