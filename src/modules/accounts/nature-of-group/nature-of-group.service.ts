import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { NatureOfGroupModel } from './nature-of-group.model';

@Injectable()
export class NatureOfGroupService extends BusinessMasterCrudService {
  protected readonly table = 'accounts.nature_of_group' as const;
  protected readonly codeColumn = 'nog_code';
  protected readonly nameColumn = 'nog_name';
  protected readonly label = 'Nature of group';

  constructor(@InjectModel(NatureOfGroupModel) model: typeof NatureOfGroupModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
