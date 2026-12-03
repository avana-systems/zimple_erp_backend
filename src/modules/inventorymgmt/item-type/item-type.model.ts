import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IItemType, IItemTypeCreation } from './item-type.interface';

/** inventorymgmt.item_type — finished goods, raw material, service, consumable (client ItemType). */
@Table({ schema: 'inventorymgmt', tableName: 'item_type', version: true })
export class ItemTypeModel extends BusinessBaseModel<IItemType, IItemTypeCreation> implements IItemType {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare item_type_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare item_type_name: string;

  @Column({ type: DataType.STRING(10), allowNull: true })
  declare item_type_symbol: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_stock_tracked: boolean | null;

  @Column(DataType.TEXT)
  declare about: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
