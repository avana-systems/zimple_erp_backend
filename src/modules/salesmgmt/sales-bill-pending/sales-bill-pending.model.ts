import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { HeldBillHeader, ISalesBillPending, ISalesBillPendingCreation } from './sales-bill-pending.interface';

/** salesmgmt.sales_bill_pending — held / parked POS bills, one row per line, grouped by pending_bill_ref (client SalesBillPending). */
@Table({ schema: 'salesmgmt', tableName: 'sales_bill_pending' })
export class SalesBillPendingModel extends BusinessLineModel<ISalesBillPending, ISalesBillPendingCreation> implements ISalesBillPending {
  @Column({ type: DataType.UUID, allowNull: false })
  declare pending_bill_ref: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare pending_bill_name: string | null;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare counter_master_id: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare customer_master_id: string | null;

  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare line_no: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.STRING(64), allowNull: true })
  declare item_barcode: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare item_child_barcode_id: string | null;

  @Column({ type: DataType.STRING(30), allowNull: true })
  declare item_child_barcode: string | null;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare item_name: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare item_mrp: string | null;

  @Column({ type: DataType.DECIMAL(18, 4), allowNull: true })
  declare item_pur_rate: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare item_sale_rate: string | null;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare item_qty: string;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare item_discount_pct: string;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare item_gst: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare item_row_total: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare item_discount_amount: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare item_tax_master_id: string | null;

  @Column({ type: DataType.JSONB, allowNull: true })
  declare item_serial_numbers: string[] | null;

  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: {} })
  declare pending_bill_header: HeldBillHeader;

  @Column({ type: DataType.UUID, allowNull: true })
  declare employee_master_id: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare created_by: string | null;
}
