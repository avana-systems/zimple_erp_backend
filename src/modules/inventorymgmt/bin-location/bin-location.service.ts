import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { BinLocationModel } from './bin-location.model';

@Injectable()
export class BinLocationService extends BusinessMasterCrudService {
  protected readonly table = 'inventorymgmt.bin_location' as const;
  protected readonly codeColumn = 'bin_location_code';
  protected readonly nameColumn = 'bin_code';
  protected readonly label = 'Bin location';

  constructor(@InjectModel(BinLocationModel) model: typeof BinLocationModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
