import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { INatureOfGroup, INatureOfGroupCreation } from './nature-of-group.interface';

/** accounts.nature_of_group — Assets, Liabilities, Income, Expenses; copied from central data (client NatureOfGroup). */
@Table({ schema: 'accounts', tableName: 'nature_of_group', version: true })
export class NatureOfGroupModel extends BusinessBaseModel<INatureOfGroup, INatureOfGroupCreation> implements INatureOfGroup {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare nog_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare nog_name: string;

  @Column({ type: DataType.STRING(10), allowNull: false })
  declare nog_symbol: string;

  @Column({ type: DataType.STRING(1), allowNull: false })
  declare nog_operator: string;

  declare version: number;
}
