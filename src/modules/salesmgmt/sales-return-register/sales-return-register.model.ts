import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { ISalesReturnRegister, ISalesReturnRegisterCreation, ISalesReturnRegisterDetails, ISalesReturnRegisterDetailsCreation, ISalesReturnRegisterMop, ISalesReturnRegisterMopCreation } from './sales-return-register.interface';

/** salesmgmt.sales_return_register — customer returns against a bill (client SalesReturnRegister). */
@Table({ schema: 'salesmgmt', tableName: 'sales_return_register', version: true })
export class SalesReturnRegisterModel extends BusinessBaseModel<ISalesReturnRegister, ISalesReturnRegisterCreation> implements ISalesReturnRegister {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare sales_return_register_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare counter_master_id: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare cashier_shift_id: string | null;

  @Column({ type: DataType.UUID, allowNull: false })
  declare financial_year_id: string;

  @Column({ type: DataType.STRING(9), allowNull: false })
  declare financial_year: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare sales_return_type_id: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare sales_register_id: string | null;

  @Column({ type: DataType.STRING(30), allowNull: true })
  declare bill_num: string | null;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare return_bill_num: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare customer_master_id: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare sale_return_date_time: Date;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare business_date: string;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_inter_state: boolean;

  @Column({ type: DataType.CHAR(2), allowNull: true })
  declare place_of_supply: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare taxable_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare cgst_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare sgst_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare igst_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare cess_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare round_off: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare total_amount: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare refund_method: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare mop_id: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare mop_acc_id: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare refunded_amount: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare credit_note_id: string | null;

  /** GST credit note e-invoice (CRN): not_applicable | pending | generated | failed | cancelled. */
  @Column({ type: DataType.STRING(20), allowNull: false, defaultValue: 'not_applicable' })
  declare einvoice_status: string;

  @Column({ type: DataType.STRING(64), allowNull: true })
  declare irn: string | null;

  @Column({ type: DataType.STRING(20), allowNull: true })
  declare irn_ack_no: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare irn_ack_date: Date | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare signed_qr_code: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare irn_cancelled_at: Date | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare irn_cancel_reason: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare comments: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  @Column({ type: DataType.DATE, allowNull: true })
  declare cancelled_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare cancelled_by: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare cancel_reason: string | null;

  declare version: number;
}

/** salesmgmt.sales_return_register_details — returned lines (client SalesReturnRegisterDetails). */
@Table({ schema: 'salesmgmt', tableName: 'sales_return_register_details' })
export class SalesReturnRegisterDetailsModel extends BusinessLineModel<ISalesReturnRegisterDetails, ISalesReturnRegisterDetailsCreation> implements ISalesReturnRegisterDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare sales_return_register_id: string;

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

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare item_mrp: string | null;

  @Column({ type: DataType.DECIMAL(18, 4), allowNull: true })
  declare item_pur_rate: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare item_sale_rate: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare item_qty: string | null;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare discount_pct: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare discount_amount: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare item_tax_master_id: string | null;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare item_gst_rate: string;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare cess_rate: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare taxable_value: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare cgst_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare sgst_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare igst_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare cess_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare item_row_total: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare sales_register_details_id: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare restock: boolean;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare return_reason: string | null;
}

/** salesmgmt.sales_return_register_mop — refunds paid out (client SalesReturnRegisterMOP); the refund register (SRD 3.06). */
@Table({ schema: 'salesmgmt', tableName: 'sales_return_register_mop', updatedAt: false })
export class SalesReturnRegisterMopModel extends Model<ISalesReturnRegisterMop, ISalesReturnRegisterMopCreation> implements ISalesReturnRegisterMop {
  @PrimaryKey
  @Column({ type: DataType.UUID, allowNull: false })
  declare business_id: string;

  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, allowNull: true })
  declare id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare sales_return_register_id: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare mode_of_payment_id: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare mop_account_id: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare mop_id_amount: string;

  @Column({ type: DataType.STRING(50), allowNull: true })
  declare mop_amount_reference_no: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_redeemed: boolean;

  @Column({ type: DataType.UUID, allowNull: true })
  declare cashier_shift_id: string | null;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;

  @Column({ type: DataType.UUID, allowNull: true })
  declare created_by: string | null;
}
