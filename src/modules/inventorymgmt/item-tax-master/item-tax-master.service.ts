import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { ItemTaxMasterModel } from './item-tax-master.model';

@Injectable()
export class ItemTaxMasterService extends BusinessMasterCrudService {
  protected readonly table = 'inventorymgmt.item_tax_master' as const;
  protected readonly codeColumn = 'item_tax_master_code';
  protected readonly nameColumn = 'item_tax_name';
  protected readonly label = 'Item tax';

  constructor(@InjectModel(ItemTaxMasterModel) model: typeof ItemTaxMasterModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
