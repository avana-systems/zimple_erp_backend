import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { ISalesDeliveryChallanRegister, ISalesDeliveryChallanRegisterCreation, ISalesDeliveryChallanRegisterDetails, ISalesDeliveryChallanRegisterDetailsCreation } from './sales-delivery-challan-register.interface';

/** salesmgmt.sales_delivery_challan_register — Delivery challans — goods sent before billing; posting moves stock out. */
@Table({ schema: 'salesmgmt', tableName: 'sales_delivery_challan_register', version: true })
export class SalesDeliveryChallanRegisterModel extends BusinessBaseModel<ISalesDeliveryChallanRegister, ISalesDeliveryChallanRegisterCreation> implements ISalesDeliveryChallanRegister {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare sales_delivery_challan_register_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare financial_year_id: string;

  @Column({ type: DataType.STRING(9), allowNull: false })
  declare financial_year: string;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare challan_num: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare challan_date: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare customer_master_id: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare customer_name: string | null;

  @Column({ type: DataType.CHAR(15), allowNull: true })
  declare customer_gstin: string | null;

  @Column({ type: DataType.CHAR(2), allowNull: true })
  declare place_of_supply: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_inter_state: boolean;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare price_includes_tax: boolean;

  @Column({ type: DataType.UUID, allowNull: true })
  declare sales_agent_master_id: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare vehicle_no: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare transporter: string | null;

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

  @Column({ type: DataType.TEXT, allowNull: true })
  declare source_doc_type: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare source_doc_id: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare converted_doc_type: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare converted_doc_id: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare stock_posted: boolean;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare comments: string | null;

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

/** salesmgmt.sales_delivery_challan_register_details — lines of sales_delivery_challan_register. */
@Table({ schema: 'salesmgmt', tableName: 'sales_delivery_challan_register_details' })
export class SalesDeliveryChallanRegisterDetailsModel extends BusinessLineModel<ISalesDeliveryChallanRegisterDetails, ISalesDeliveryChallanRegisterDetailsCreation> implements ISalesDeliveryChallanRegisterDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare sales_delivery_challan_register_id: string;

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
  declare source_line_id: string | null;
}
