import { Column, DataType, Table } from 'sequelize-typescript';
import { PurchaseHeaderBaseModel, PurchaseLotLineBaseModel } from '../purchase-document/purchase-document.model';
import { IPurchaseInvoiceRegister, IPurchaseInvoiceRegisterDetails, ItcStatus, PurchasePaymentMode } from './purchase-invoice-register.interface';

/** purchasemgmt.purchase_invoice_register (client PurchaseInvoiceRegister). Shared columns come from PurchaseHeaderBaseModel. */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_invoice_register', version: true })
export class PurchaseInvoiceRegisterModel extends PurchaseHeaderBaseModel<IPurchaseInvoiceRegister> implements IPurchaseInvoiceRegister {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare purchase_invoice_register_code: number;

  @Column(DataType.STRING(30))
  declare purchase_invoice_no: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare purchase_invoice_date: string;

  @Column(DataType.UUID)
  declare purchase_order_register_id: string | null;

  @Column(DataType.UUID)
  declare purchase_challan_register_id: string | null;

  @Column(DataType.DATEONLY)
  declare due_date: string | null;

  /** Our own bill number ("BILL NO: PINV/24-25/0894"); purchase_invoice_no is the supplier's. */
  @Column(DataType.STRING(30))
  declare purchase_entry_no: string | null;

  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'credit' })
  declare payment_mode: PurchasePaymentMode;

  @Column(DataType.UUID)
  declare mode_of_payment_id: string | null;

  @Column(DataType.STRING(50))
  declare payment_reference_no: string | null;

  @Column(DataType.DATEONLY)
  declare cheque_date: string | null;

  /** Payment recorded when a bank / cheque bill was posted. */
  @Column(DataType.UUID)
  declare supplier_payment_id: string | null;

  @Column(DataType.STRING(12))
  declare eway_bill_no: string | null;

  @Column(DataType.DATEONLY)
  declare eway_bill_date: string | null;

  @Column(DataType.STRING(64))
  declare supplier_irn: string | null;

  @Column(DataType.STRING(20))
  declare supplier_ack_no: string | null;

  @Column(DataType.STRING(15))
  declare vehicle_no: string | null;

  @Column(DataType.STRING(100))
  declare transporter_name: string | null;

  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'pending' })
  declare itc_status: ItcStatus;

  @Column(DataType.DATE)
  declare itc_checked_at: Date | null;

  @Column(DataType.TEXT)
  declare itc_remarks: string | null;

  /** "Purchase Entry Counter #01": counter the bill was keyed in at (same location). */
  @Column(DataType.UUID)
  declare counter_master_id: string | null;
}

/** purchasemgmt.purchase_invoice_register_details (client PurchaseInvoiceRegisterDetails). */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_invoice_register_details' })
export class PurchaseInvoiceRegisterDetailsModel extends PurchaseLotLineBaseModel<IPurchaseInvoiceRegisterDetails> implements IPurchaseInvoiceRegisterDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare purchase_invoice_register_id: string;

  @Column(DataType.UUID)
  declare purchase_challan_register_details_id: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare is_consignment: boolean;
}
