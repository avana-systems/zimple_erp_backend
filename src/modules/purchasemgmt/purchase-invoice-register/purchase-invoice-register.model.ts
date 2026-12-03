import { Column, DataType, Table } from 'sequelize-typescript';
import { PurchaseHeaderBaseModel, PurchaseLotLineBaseModel } from '../purchase-document/purchase-document.model';
import { IPurchaseInvoiceRegister, IPurchaseInvoiceRegisterDetails } from './purchase-invoice-register.interface';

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
