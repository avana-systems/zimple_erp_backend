import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IStockQuarantine, IStockQuarantineCreation } from './stock-quarantine.interface';

/** inventorymgmt.stock_quarantine — damaged / quarantined stock held out of sellable stock until released or written off (SRD 5.33). */
@Table({ schema: 'inventorymgmt', tableName: 'stock_quarantine', version: true })
export class StockQuarantineModel extends BusinessBaseModel<IStockQuarantine, IStockQuarantineCreation> implements IStockQuarantine {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare stock_quarantine_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_child_barcode_id: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare item_qty: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare released_qty: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare written_off_qty: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare reason: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare source_doc_type: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare source_doc_id: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  declare version: number;
}
