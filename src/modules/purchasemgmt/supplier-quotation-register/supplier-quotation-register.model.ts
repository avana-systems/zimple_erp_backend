import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { ISupplierQuotationRegister, ISupplierQuotationRegisterCreation, ISupplierQuotationRegisterDetails, ISupplierQuotationRegisterDetailsCreation } from './supplier-quotation-register.interface';

/** purchasemgmt.supplier_quotation_register — suppliers' price quotes, compared side by side (SRD 4.14). */
@Table({ schema: 'purchasemgmt', tableName: 'supplier_quotation_register', version: true })
export class SupplierQuotationRegisterModel extends BusinessBaseModel<ISupplierQuotationRegister, ISupplierQuotationRegisterCreation> implements ISupplierQuotationRegister {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare supplier_quotation_register_code: number;

  @Column({ type: DataType.STRING(30), allowNull: true })
  declare quotation_no: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare quotation_date: string;

  @Column({ type: DataType.DATEONLY, allowNull: true })
  declare valid_until: string | null;

  @Column({ type: DataType.UUID, allowNull: false })
  declare account_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare purchase_requisition_register_id: string | null;

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare delivery_days: number | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare payment_terms: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare freight: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare remarks: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  declare version: number;
}

/** purchasemgmt.supplier_quotation_register_details — quoted lines. */
@Table({ schema: 'purchasemgmt', tableName: 'supplier_quotation_register_details' })
export class SupplierQuotationRegisterDetailsModel extends BusinessLineModel<ISupplierQuotationRegisterDetails, ISupplierQuotationRegisterDetailsCreation> implements ISupplierQuotationRegisterDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare supplier_quotation_register_id: string;

  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare line_no: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare quoted_qty: string;

  @Column({ type: DataType.DECIMAL(18, 4), allowNull: false })
  declare rate: string;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare discount_pct: string;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare gst_rate: string;

  @Column({ type: DataType.DECIMAL(18, 4), allowNull: false })
  declare net_rate: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare mrp: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_selected: boolean;

  @Column({ type: DataType.UUID, allowNull: true })
  declare purchase_requisition_register_details_id: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare remarks: string | null;
}
