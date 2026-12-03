import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { ItemSubGroupModel } from './item-sub-group.model';

@Injectable()
export class ItemSubGroupService extends BusinessMasterCrudService {
  protected readonly table = 'inventorymgmt.item_sub_group' as const;
  protected readonly codeColumn = 'item_sub_group_code';
  protected readonly nameColumn = 'item_sub_group_name';
  protected readonly label = 'Item sub group';

  constructor(@InjectModel(ItemSubGroupModel) model: typeof ItemSubGroupModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
