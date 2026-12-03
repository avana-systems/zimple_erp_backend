import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { IStockVoucher, IStockVoucherCreation, IStockVoucherDetails, IStockVoucherDetailsCreation } from './stock-voucher.interface';

/** inventorymgmt.stock_voucher — consumption, wastage, theft/shortage, material issue and receipt vouchers (SRD 5.25-5.28). */
@Table({ schema: 'inventorymgmt', tableName: 'stock_voucher', version: true })
export class StockVoucherModel extends BusinessBaseModel<IStockVoucher, IStockVoucherCreation> implements IStockVoucher {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare stock_voucher_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare voucher_type: string;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare voucher_no: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare voucher_date: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare financial_year_id: string;

  @Column({ type: DataType.STRING(9), allowNull: false })
  declare financial_year: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare issued_to: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare reason: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare total_value: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  @Column({ type: DataType.DATE, allowNull: true })
  declare posted_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare posted_by: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare cancelled_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare cancelled_by: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare cancel_reason: string | null;

  declare version: number;
}

/** inventorymgmt.stock_voucher_details — voucher lines (lots out, or new lots in for receipts). */
@Table({ schema: 'inventorymgmt', tableName: 'stock_voucher_details' })
export class StockVoucherDetailsModel extends BusinessLineModel<IStockVoucherDetails, IStockVoucherDetailsCreation> implements IStockVoucherDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare stock_voucher_id: string;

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

  @Column({ type: DataType.DECIMAL(18, 4), allowNull: true })
  declare unit_cost: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare line_value: string;

  @Column({ type: DataType.DECIMAL(18, 4), allowNull: true })
  declare item_pur_rate: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare item_mrp: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare item_sale_rate: string | null;

  @Column({ type: DataType.STRING(40), allowNull: true })
  declare batch_no: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: true })
  declare expiry_date: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare remarks: string | null;
}
