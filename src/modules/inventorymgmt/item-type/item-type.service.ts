import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { ItemTypeModel } from './item-type.model';

@Injectable()
export class ItemTypeService extends BusinessMasterCrudService {
  protected readonly table = 'inventorymgmt.item_type' as const;
  protected readonly codeColumn = 'item_type_code';
  protected readonly nameColumn = 'item_type_name';
  protected readonly label = 'Item type';

  constructor(@InjectModel(ItemTypeModel) model: typeof ItemTypeModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
