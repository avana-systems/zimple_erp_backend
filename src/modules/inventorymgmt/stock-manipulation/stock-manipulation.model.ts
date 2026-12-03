import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { DocumentStatus } from '../../../common/utils/document-status.util';
import { IStockManipulation, IStockManipulationCreation } from './stock-manipulation.interface';

/** inventorymgmt.stock_manipulation (client StockManipulation). */
@Table({ schema: 'inventorymgmt', tableName: 'stock_manipulation', version: true })
export class StockManipulationModel extends BusinessBaseModel<IStockManipulation, IStockManipulationCreation> implements IStockManipulation {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare stock_manipulation_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare stock_manipulation_type_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_child_barcode_id: string;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare child_barcode: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: false })
  declare item_qty: string;

  @Column({ type: DataType.DECIMAL(18, 4), allowNull: false })
  declare item_pur_rate: string;

  @Column(DataType.DECIMAL(18, 2))
  declare item_mrp: string | null;

  @Column(DataType.DECIMAL(18, 2))
  declare item_sale_rate: string | null;

  @Column(DataType.TEXT)
  declare stock_manipulation_comments: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare stock_manipulation_date: string;

  @Default(DocumentStatus.Draft)
  @Column({ type: DataType.TEXT, allowNull: false })
  declare status: DocumentStatus;

  @Column(DataType.DATE)
  declare posted_at: Date | null;

  @Column(DataType.UUID)
  declare posted_by: string | null;

  @Column(DataType.DATE)
  declare cancelled_at: Date | null;

  @Column(DataType.UUID)
  declare cancelled_by: string | null;

  @Column(DataType.TEXT)
  declare cancel_reason: string | null;

  declare version: number;
}
