import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { ItemCategoryModel } from './item-category.model';

@Injectable()
export class ItemCategoryService extends BusinessMasterCrudService {
  protected readonly table = 'inventorymgmt.item_category' as const;
  protected readonly codeColumn = 'item_category_code';
  protected readonly nameColumn = 'item_category_name';
  protected readonly label = 'Item category';

  constructor(@InjectModel(ItemCategoryModel) model: typeof ItemCategoryModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
