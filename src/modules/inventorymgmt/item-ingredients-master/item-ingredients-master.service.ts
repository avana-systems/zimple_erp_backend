import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { ItemIngredientsMasterModel } from './item-ingredients-master.model';

@Injectable()
export class ItemIngredientsMasterService extends BusinessMasterCrudService {
  protected readonly table = 'inventorymgmt.item_ingredients_master' as const;
  protected readonly codeColumn = 'item_ingredients_master_code';
  protected readonly nameColumn = 'ingredient_name';
  protected readonly label = 'Ingredient';

  constructor(@InjectModel(ItemIngredientsMasterModel) model: typeof ItemIngredientsMasterModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
