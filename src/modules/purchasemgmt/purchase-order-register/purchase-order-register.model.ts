import { Column, DataType, Table } from 'sequelize-typescript';
import { PurchaseHeaderBaseModel, PurchaseLineBaseModel } from '../purchase-document/purchase-document.model';
import { IPurchaseOrderRegister, IPurchaseOrderRegisterDetails } from './purchase-order-register.interface';

/** purchasemgmt.purchase_order_register (client PurchaseOrderRegister). Shared columns come from PurchaseHeaderBaseModel. */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_order_register', version: true })
export class PurchaseOrderRegisterModel extends PurchaseHeaderBaseModel<IPurchaseOrderRegister> implements IPurchaseOrderRegister {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare purchase_order_register_code: number;

  @Column(DataType.STRING(30))
  declare purchase_order_no: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare purchase_order_date: string;

  @Column(DataType.DATEONLY)
  declare expected_date: string | null;
}

/** purchasemgmt.purchase_order_register_details (client PurchaseOrderRegisterDetails). */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_order_register_details' })
export class PurchaseOrderRegisterDetailsModel extends PurchaseLineBaseModel<IPurchaseOrderRegisterDetails> implements IPurchaseOrderRegisterDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare purchase_order_register_id: string;
}
