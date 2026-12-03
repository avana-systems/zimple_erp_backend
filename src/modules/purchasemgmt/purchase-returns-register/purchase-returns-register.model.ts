import { Column, DataType, Table } from 'sequelize-typescript';
import { PurchaseHeaderBaseModel, PurchaseLotLineBaseModel } from '../purchase-document/purchase-document.model';
import { IPurchaseReturnsRegister, IPurchaseReturnsRegisterDetails } from './purchase-returns-register.interface';

/** purchasemgmt.purchase_returns_register (client PurchaseReturnsRegister). Shared columns come from PurchaseHeaderBaseModel. */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_returns_register', version: true })
export class PurchaseReturnsRegisterModel extends PurchaseHeaderBaseModel<IPurchaseReturnsRegister> implements IPurchaseReturnsRegister {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare purchase_returns_register_code: number;

  @Column(DataType.STRING(30))
  declare purchase_returns_no: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare purchase_returns_date: string;

  @Column(DataType.UUID)
  declare purchase_invoice_register_id: string | null;
}

/** purchasemgmt.purchase_returns_register_details (client PurchaseReturnsRegisterDetails). */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_returns_register_details' })
export class PurchaseReturnsRegisterDetailsModel extends PurchaseLotLineBaseModel<IPurchaseReturnsRegisterDetails> implements IPurchaseReturnsRegisterDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare purchase_returns_register_id: string;

  @Column(DataType.UUID)
  declare purchase_invoice_register_details_id: string | null;
}
