import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IItemUnit, IItemUnitCreation } from './item-unit.interface';

/** inventorymgmt.item_unit — units of measure with GST UQC codes (client ItemUnit). */
@Table({ schema: 'inventorymgmt', tableName: 'item_unit', version: true })
export class ItemUnitModel extends BusinessBaseModel<IItemUnit, IItemUnitCreation> implements IItemUnit {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare item_unit_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare item_unit_name: string;

  @Column({ type: DataType.STRING(3), allowNull: true })
  declare item_unit_uqc_code: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare item_unit_quantity_type: string | null;

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare item_unit_decimals: number | null;

  @Column(DataType.TEXT)
  declare about: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
