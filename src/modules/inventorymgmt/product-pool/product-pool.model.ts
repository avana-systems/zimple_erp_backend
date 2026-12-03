import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, Table, UpdatedAt } from 'sequelize-typescript';
import { IProductPool, IProductPoolCreation } from './product-pool.interface';

/** main.central_data_product_pool — common product pool shared by all businesses (SRD 5.11): search and import ready-made items. */
@Table({ schema: 'main', tableName: 'central_data_product_pool' })
export class ProductPoolModel extends Model<IProductPool, IProductPoolCreation> implements IProductPool {
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, allowNull: true })
  declare id: string;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare product_pool_code: number;

  @Column({ type: DataType.STRING(64), allowNull: true })
  declare barcode: string | null;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare product_name: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare brand_name: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare company_name: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare category_name: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare unit_name: string | null;

  @Column({ type: DataType.STRING(8), allowNull: true })
  declare hsn_code: string | null;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare gst_rate: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare mrp: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare pack_size: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare description: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare contributed_by_business_id: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_verified: boolean;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_active: boolean;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;

  @UpdatedAt
  @Column({ type: DataType.DATE, field: 'updated_at' })
  declare updated_at: Date;
}
