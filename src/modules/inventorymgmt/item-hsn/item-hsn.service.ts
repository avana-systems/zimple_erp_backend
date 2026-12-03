import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { ItemHsnModel } from './item-hsn.model';

@Injectable()
export class ItemHsnService extends BusinessMasterCrudService {
  protected readonly table = 'inventorymgmt.item_hsn' as const;
  protected readonly codeColumn = 'item_hsn_code';
  protected readonly nameColumn = 'item_hsn';
  protected readonly label = 'Item HSN';

  constructor(@InjectModel(ItemHsnModel) model: typeof ItemHsnModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
