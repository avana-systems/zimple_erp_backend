import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { IStockReservation, IStockReservationCreation } from './stock-reservation.interface';

/** inventorymgmt.stock_reservation — quantity promised to sales orders; available = on hand − reserved (SRD 5.34). */
@Table({ schema: 'inventorymgmt', tableName: 'stock_reservation' })
export class StockReservationModel extends BusinessLineModel<IStockReservation, IStockReservationCreation> implements IStockReservation {
  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare item_child_barcode_id: string | null;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare reserved_qty: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare fulfilled_qty: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare source_doc_type: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare source_doc_id: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare source_line_id: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  @Column({ type: DataType.DATE, allowNull: true })
  declare expires_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare created_by: string | null;
}
