import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IItemCategory, IItemCategoryCreation } from './item-category.interface';

/** inventorymgmt.item_category — top level of the item tree (client ItemCategory). */
@Table({ schema: 'inventorymgmt', tableName: 'item_category', version: true })
export class ItemCategoryModel extends BusinessBaseModel<IItemCategory, IItemCategoryCreation> implements IItemCategory {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare item_category_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare item_category_name: string;

  @Column(DataType.TEXT)
  declare about: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
