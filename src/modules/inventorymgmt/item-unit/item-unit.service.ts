import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { ItemUnitModel } from './item-unit.model';

@Injectable()
export class ItemUnitService extends BusinessMasterCrudService {
  protected readonly table = 'inventorymgmt.item_unit' as const;
  protected readonly codeColumn = 'item_unit_code';
  protected readonly nameColumn = 'item_unit_name';
  protected readonly label = 'Item unit';

  constructor(@InjectModel(ItemUnitModel) model: typeof ItemUnitModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
