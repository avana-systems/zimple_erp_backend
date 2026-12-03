import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { StockManipulationTypeModel } from './stock-manipulation-type.model';

@Injectable()
export class StockManipulationTypeService extends BusinessMasterCrudService {
  protected readonly table = 'inventorymgmt.stock_manipulation_type' as const;
  protected readonly codeColumn = 'stock_manipulation_type_code';
  protected readonly nameColumn = 'stock_manipulation_type';
  protected readonly label = 'Stock adjustment type';

  constructor(@InjectModel(StockManipulationTypeModel) model: typeof StockManipulationTypeModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
