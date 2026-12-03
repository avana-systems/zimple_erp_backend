import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { ICentralDataLocationType } from './central-data-location-type.interface';

/** main.central_data_location_type — client CentralDataLocationType. Seeded, read-only. */
@Table({ schema: 'main', tableName: 'central_data_location_type', updatedAt: false })
export class CentralDataLocationTypeModel extends Model<ICentralDataLocationType> implements ICentralDataLocationType {
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare location_type_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare location_type_name: string;

  @Column(DataType.TEXT)
  declare purpose: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_sale_permitted: boolean;

  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_purchase_permitted: boolean;

  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_stock_permitted: boolean;

  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_production_permitted: boolean;

  @Column(DataType.INTEGER)
  declare employee_limit: number | null;

  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;
}
