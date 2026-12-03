import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IStockManipulationType, IStockManipulationTypeCreation } from './stock-manipulation-type.interface';

/** inventorymgmt.stock_manipulation_type — why stock is adjusted and in which direction (client StockManipulationType). */
@Table({ schema: 'inventorymgmt', tableName: 'stock_manipulation_type', version: true })
export class StockManipulationTypeModel extends BusinessBaseModel<IStockManipulationType, IStockManipulationTypeCreation> implements IStockManipulationType {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare stock_manipulation_type_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare stock_manipulation_type: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare stock_manipulation_operator: string;

  @Column(DataType.TEXT)
  declare about: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
