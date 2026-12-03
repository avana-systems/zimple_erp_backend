import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { AccountsGroupModel } from './accounts-group.model';

@Injectable()
export class AccountsGroupService extends BusinessMasterCrudService {
  protected readonly table = 'accounts.accounts_group' as const;
  protected readonly codeColumn = 'acc_grp_code';
  protected readonly nameColumn = 'acc_grp_name';
  protected readonly label = 'Accounts group';

  constructor(@InjectModel(AccountsGroupModel) model: typeof AccountsGroupModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
