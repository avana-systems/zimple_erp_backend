import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { ISalesRegister, ISalesRegisterCreation, ISalesRegisterDetails, ISalesRegisterDetailsCreation, ISalesRegisterMop, ISalesRegisterMopCreation, ISalesRegisterStatusControl, ISalesRegisterStatusControlCreation } from './sales-register.interface';

/** salesmgmt.sales_register — POS / sales bill (client SalesRegister). Posted on save; void = cancel with stock reversal. */
@Table({ schema: 'salesmgmt', tableName: 'sales_register', version: true })
export class SalesRegisterModel extends BusinessBaseModel<ISalesRegister, ISalesRegisterCreation> implements ISalesRegister {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare sales_register_code: number;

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
  declare sales_type_id: string;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare bill_num: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare customer_master_id: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare customer_name: string | null;

  @Column({ type: DataType.STRING(16), allowNull: true })
  declare customer_phone: string | null;

  @Column({ type: DataType.CHAR(15), allowNull: true })
  declare customer_gstin: string | null;

  @Column({ type: DataType.CHAR(2), allowNull: true })
  declare place_of_supply: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_inter_state: boolean;

  @Column({ type: DataType.DATE, allowNull: true })
  declare sale_date_time: Date;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare business_date: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare sales_agent_master_id: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare price_includes_tax: boolean;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare bill_total: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare discount_total: string;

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
  declare other_charges: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare other_discounts: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare round_off: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare total_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare paid_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare balance_due: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare change_returned: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare payment_status: string;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_sales_life_cycle_complete: boolean;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare source_doc_type: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare source_doc_id: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare stock_posted: boolean;

  @Column({ type: DataType.UUID, allowNull: true })
  declare client_bill_uuid: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare offline_created_at: Date | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare sync_flagged: boolean;

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare reprint_count: number;

  @Column({ type: DataType.DATE, allowNull: true })
  declare last_printed_at: Date | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare comments: string | null;

  @Column({ type: DataType.STRING(2), allowNull: true })
  declare customer_state_code: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare billing_address: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare shipping_address: string | null;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare scheme_discount_total: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare coupon_discount: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare sales_coupon_id: string | null;

  @Column({ type: DataType.STRING(30), allowNull: true })
  declare coupon_code: string | null;

  @Default('not_applicable')
  @Column({ type: DataType.STRING(20), allowNull: false })
  declare einvoice_status: string;

  @Column({ type: DataType.STRING(64), allowNull: true })
  declare irn: string | null;

  @Column({ type: DataType.STRING(20), allowNull: true })
  declare irn_ack_no: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare irn_ack_date: Date | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare signed_qr_code: string | null;

  @Column({ type: DataType.STRING(20), allowNull: true })
  declare eway_bill_no: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare eway_bill_date: Date | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare irn_cancelled_at: Date | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare irn_cancel_reason: string | null;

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

/** salesmgmt.sales_register_details — bill lines, one per lot (client SalesRegisterDetails). */
@Table({ schema: 'salesmgmt', tableName: 'sales_register_details' })
export class SalesRegisterDetailsModel extends BusinessLineModel<ISalesRegisterDetails, ISalesRegisterDetailsCreation> implements ISalesRegisterDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare sales_register_id: string;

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
  declare discount_override_by: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare source_line_id: string | null;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare scheme_discount_amount: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare sales_scheme_id: string | null;

  @Column({ type: DataType.STRING(60), allowNull: true })
  declare scheme_label: string | null;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare bill_discount_amount: string;
}

/** salesmgmt.sales_register_mop — payments against a bill, incl. split and later collections (client SalesRegisterMOP). */
@Table({ schema: 'salesmgmt', tableName: 'sales_register_mop', updatedAt: false })
export class SalesRegisterMopModel extends Model<ISalesRegisterMop, ISalesRegisterMopCreation> implements ISalesRegisterMop {
  @PrimaryKey
  @Column({ type: DataType.UUID, allowNull: false })
  declare business_id: string;

  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, allowNull: true })
  declare id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare sales_register_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare mode_of_payment_id: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare mop_account_id: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare mop_id_amount: string;

  @Column({ type: DataType.STRING(50), allowNull: true })
  declare mop_amount_reference_no: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare credit_note_id: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare cashier_shift_id: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_collection: boolean;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;

  @Column({ type: DataType.UUID, allowNull: true })
  declare created_by: string | null;
}

/** salesmgmt.sales_register_status_control — order lifecycle of a bill: received, packed, dispatched, delivered, paid (client SalesRegisterSatusControl). */
@Table({ schema: 'salesmgmt', tableName: 'sales_register_status_control', version: true })
export class SalesRegisterStatusControlModel extends BusinessBaseModel<ISalesRegisterStatusControl, ISalesRegisterStatusControlCreation> implements ISalesRegisterStatusControl {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare status_control_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare sales_register_id: string;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_order_received: boolean;

  @Column({ type: DataType.DATE, allowNull: true })
  declare is_order_received_timestamp: Date | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_order_packed: boolean;

  @Column({ type: DataType.DATE, allowNull: true })
  declare is_order_packed_timestamp: Date | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_order_dispatched: boolean;

  @Column({ type: DataType.DATE, allowNull: true })
  declare is_order_dispatched_timestamp: Date | null;

  @Column({ type: DataType.STRING(10), allowNull: true })
  declare customer_otp: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_order_delivered: boolean;

  @Column({ type: DataType.DATE, allowNull: true })
  declare is_order_delivered_timestamp: Date | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare customer_signature_url: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_payment_complete: boolean;

  @Column({ type: DataType.DATE, allowNull: true })
  declare is_payment_complete_timestamp: Date | null;

  declare version: number;
}
