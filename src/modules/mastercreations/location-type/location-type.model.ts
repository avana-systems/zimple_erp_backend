import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { ILocationType, ILocationTypeCreation } from './location-type.interface';

/** mastercreations.location_type — what a location may do: sell, buy, hold stock, produce; staff limit. */
@Table({ schema: 'mastercreations', tableName: 'location_type', version: true })
export class LocationTypeModel extends BusinessBaseModel<ILocationType, ILocationTypeCreation> implements ILocationType {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare location_type_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare location_type_name: string;

  @Column(DataType.TEXT)
  declare purpose: string | null;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_sale_permitted: boolean;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_purchase_permitted: boolean;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_stock_permitted: boolean;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_production_permitted: boolean;

  @Column(DataType.INTEGER)
  declare employee_limit: number | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
