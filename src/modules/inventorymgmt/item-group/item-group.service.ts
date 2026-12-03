import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { ItemGroupModel } from './item-group.model';

@Injectable()
export class ItemGroupService extends BusinessMasterCrudService {
  protected readonly table = 'inventorymgmt.item_group' as const;
  protected readonly codeColumn = 'item_group_code';
  protected readonly nameColumn = 'item_group_name';
  protected readonly label = 'Item group';

  constructor(@InjectModel(ItemGroupModel) model: typeof ItemGroupModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
