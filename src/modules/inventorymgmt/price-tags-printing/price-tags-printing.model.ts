import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { IPriceTagsPrinting, IPriceTagsPrintingCreation } from './price-tags-printing.interface';

/** inventorymgmt.price_tags_printing (client PriceTagsPrinting) — insert-only log. */
@Table({ schema: 'inventorymgmt', tableName: 'price_tags_printing', updatedAt: false })
export class PriceTagsPrintingModel extends Model<IPriceTagsPrinting, IPriceTagsPrintingCreation> implements IPriceTagsPrinting {
  @PrimaryKey
  @Column(DataType.UUID)
  declare business_id: string;

  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare price_tags_printing_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_child_barcode_id: string;

  @Column(DataType.STRING(64))
  declare item_barcode: string | null;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare child_barcode: string;

  @Column(DataType.DECIMAL(18, 2))
  declare item_mrp: string | null;

  @Column(DataType.DECIMAL(18, 2))
  declare item_sale_rate: string | null;

  @Default('0')
  @Column({ type: DataType.DECIMAL(7, 4), allowNull: false })
  declare item_discount_percent: string;

  @Column(DataType.DECIMAL(18, 2))
  declare item_discount_rate: string | null;

  @Default(1)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare copies: number;

  @Column(DataType.DECIMAL(18, 2))
  declare item_row_total: string | null;

  @Default(DataType.NOW)
  @Column({ type: DataType.DATE, allowNull: false })
  declare price_tag_printing_date_time: Date;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;

  @Column(DataType.UUID)
  declare created_by: string | null;
}
