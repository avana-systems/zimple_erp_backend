import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IItemGroup, IItemGroupCreation } from './item-group.interface';

/** inventorymgmt.item_group — second level, inside a category (client ItemGroup). */
@Table({ schema: 'inventorymgmt', tableName: 'item_group', version: true })
export class ItemGroupModel extends BusinessBaseModel<IItemGroup, IItemGroupCreation> implements IItemGroup {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare item_group_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare item_group_name: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_category_id: string;

  @Column(DataType.TEXT)
  declare about: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
