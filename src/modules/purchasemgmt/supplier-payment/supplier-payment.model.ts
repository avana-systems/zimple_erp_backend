import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { ISupplierPayment, ISupplierPaymentAllocation, ISupplierPaymentAllocationCreation, ISupplierPaymentCreation } from './supplier-payment.interface';

/** purchasemgmt.supplier_payment — payments made to suppliers, allocated to invoices. */
@Table({ schema: 'purchasemgmt', tableName: 'supplier_payment', version: true })
export class SupplierPaymentModel extends BusinessBaseModel<ISupplierPayment, ISupplierPaymentCreation> implements ISupplierPayment {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare supplier_payment_code: number;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare payment_no: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare payment_date: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare account_master_id: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare location_master_id: string | null;

  @Column({ type: DataType.UUID, allowNull: false })
  declare financial_year_id: string;

  @Column({ type: DataType.STRING(9), allowNull: false })
  declare financial_year: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare amount: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare mode_of_payment_id: string | null;

  @Column({ type: DataType.STRING(50), allowNull: true })
  declare reference_no: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare remarks: string | null;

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

/** purchasemgmt.supplier_payment_allocation — part of a payment settled against an invoice. */
@Table({ schema: 'purchasemgmt', tableName: 'supplier_payment_allocation' })
export class SupplierPaymentAllocationModel extends BusinessLineModel<ISupplierPaymentAllocation, ISupplierPaymentAllocationCreation> implements ISupplierPaymentAllocation {
  @Column({ type: DataType.UUID, allowNull: false })
  declare supplier_payment_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare purchase_invoice_register_id: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare amount: string;
}
