import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { ItemBrandModel } from './item-brand.model';

@Injectable()
export class ItemBrandService extends BusinessMasterCrudService {
  protected readonly table = 'inventorymgmt.item_brand' as const;
  protected readonly codeColumn = 'item_brand_code';
  protected readonly nameColumn = 'item_brand_name';
  protected readonly label = 'Item brand';

  constructor(@InjectModel(ItemBrandModel) model: typeof ItemBrandModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
