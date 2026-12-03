import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { DocumentStatus } from '../../../common/utils/document-status.util';
import { IOpeningStock, IOpeningStockCreation } from './opening-stock.interface';

/** inventorymgmt.opening_stock (client OpeningStock). */
@Table({ schema: 'inventorymgmt', tableName: 'opening_stock', version: true })
export class OpeningStockModel extends BusinessBaseModel<IOpeningStock, IOpeningStockCreation> implements IOpeningStock {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare opening_stock_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare financial_year_id: string;

  @Column({ type: DataType.STRING(9), allowNull: false })
  declare financial_year: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column(DataType.UUID)
  declare item_child_barcode_id: string | null;

  @Column(DataType.STRING(30))
  declare child_barcode: string | null;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: false })
  declare item_qty: string;

  @Column({ type: DataType.DECIMAL(18, 4), allowNull: false })
  declare item_pur_rate: string;

  @Column(DataType.DECIMAL(18, 2))
  declare item_mrp: string | null;

  @Column(DataType.DECIMAL(18, 2))
  declare item_sale_rate: string | null;

  @Column(DataType.STRING(40))
  declare batch_no: string | null;

  @Column(DataType.DATEONLY)
  declare expiry_date: string | null;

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
