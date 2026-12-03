import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IItemSubGroup, IItemSubGroupCreation } from './item-sub-group.interface';

/** inventorymgmt.item_sub_group — third level, inside a group (client ItemSubGroup). */
@Table({ schema: 'inventorymgmt', tableName: 'item_sub_group', version: true })
export class ItemSubGroupModel extends BusinessBaseModel<IItemSubGroup, IItemSubGroupCreation> implements IItemSubGroup {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare item_sub_group_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare item_sub_group_name: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_group_id: string;

  @Column(DataType.TEXT)
  declare about: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
