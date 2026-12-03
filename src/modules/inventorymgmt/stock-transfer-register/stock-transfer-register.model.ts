import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { IStockTransferRegister, IStockTransferRegisterCreation, IStockTransferRegisterDetails, IStockTransferRegisterDetailsCreation } from './stock-transfer-register.interface';

/** inventorymgmt.stock_transfer_register — stock moved between locations: dispatch, then receipt (SRD 5.19-5.21). */
@Table({ schema: 'inventorymgmt', tableName: 'stock_transfer_register', version: true })
export class StockTransferRegisterModel extends BusinessBaseModel<IStockTransferRegister, IStockTransferRegisterCreation> implements IStockTransferRegister {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare stock_transfer_register_code: number;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare transfer_no: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare transfer_date: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare from_location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare to_location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare financial_year_id: string;

  @Column({ type: DataType.STRING(9), allowNull: false })
  declare financial_year: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare total_value: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare remarks: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  @Column({ type: DataType.DATE, allowNull: true })
  declare dispatched_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare dispatched_by: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare received_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare received_by: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: true })
  declare received_date: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare receipt_remarks: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare cancelled_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare cancelled_by: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare cancel_reason: string | null;

  declare version: number;
}

/** inventorymgmt.stock_transfer_register_details — lots sent and received. */
@Table({ schema: 'inventorymgmt', tableName: 'stock_transfer_register_details' })
export class StockTransferRegisterDetailsModel extends BusinessLineModel<IStockTransferRegisterDetails, IStockTransferRegisterDetailsCreation> implements IStockTransferRegisterDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare stock_transfer_register_id: string;

  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare line_no: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare item_child_barcode_id: string | null;

  @Column({ type: DataType.STRING(30), allowNull: true })
  declare item_child_barcode: string | null;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare item_qty: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare received_qty: string | null;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare shortage_qty: string | null;

  @Column({ type: DataType.DECIMAL(18, 4), allowNull: true })
  declare unit_cost: string | null;
}
