import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { IPurchaseRequisitionRegister, IPurchaseRequisitionRegisterCreation, IPurchaseRequisitionRegisterDetails, IPurchaseRequisitionRegisterDetailsCreation } from './purchase-requisition-register.interface';

/** purchasemgmt.purchase_requisition_register — internal request to buy (SRD 4.13). */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_requisition_register', version: true })
export class PurchaseRequisitionRegisterModel extends BusinessBaseModel<IPurchaseRequisitionRegister, IPurchaseRequisitionRegisterCreation> implements IPurchaseRequisitionRegister {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare purchase_requisition_register_code: number;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare requisition_no: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare requisition_date: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare financial_year_id: string;

  @Column({ type: DataType.STRING(9), allowNull: false })
  declare financial_year: string;

  @Column({ type: DataType.DATEONLY, allowNull: true })
  declare required_by: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare priority: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare requested_by: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  @Column({ type: DataType.DATE, allowNull: true })
  declare submitted_at: Date | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare approved_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare approved_by: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare rejection_reason: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare converted_purchase_order_id: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare remarks: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare cancelled_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare cancelled_by: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare cancel_reason: string | null;

  declare version: number;
}

/** purchasemgmt.purchase_requisition_register_details — items requested. */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_requisition_register_details' })
export class PurchaseRequisitionRegisterDetailsModel extends BusinessLineModel<IPurchaseRequisitionRegisterDetails, IPurchaseRequisitionRegisterDetailsCreation> implements IPurchaseRequisitionRegisterDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare purchase_requisition_register_id: string;

  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare line_no: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare required_qty: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare approved_qty: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare preferred_supplier_id: string | null;

  @Column({ type: DataType.DECIMAL(18, 4), allowNull: true })
  declare estimated_rate: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare remarks: string | null;
}
