import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IAccountsGroup, IAccountsGroupCreation } from './accounts-group.interface';

/** accounts.accounts_group — account groups of a business (client AccountsGroup); seeded groups carry an acc_grp_key. */
@Table({ schema: 'accounts', tableName: 'accounts_group', version: true })
export class AccountsGroupModel extends BusinessBaseModel<IAccountsGroup, IAccountsGroupCreation> implements IAccountsGroup {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare acc_grp_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare acc_grp_name: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare nature_of_group_id: string;

  @Column(DataType.STRING(40))
  declare acc_grp_key: string | null;

  @Column(DataType.BOOLEAN)
  declare is_system: boolean;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
