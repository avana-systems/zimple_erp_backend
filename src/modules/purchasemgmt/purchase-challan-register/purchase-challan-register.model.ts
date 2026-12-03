import { Column, DataType, Table } from 'sequelize-typescript';
import { PurchaseHeaderBaseModel, PurchaseLotLineBaseModel } from '../purchase-document/purchase-document.model';
import { IPurchaseChallanRegister, IPurchaseChallanRegisterDetails } from './purchase-challan-register.interface';

/** purchasemgmt.purchase_challan_register (client PurchaseChallanRegister). Shared columns come from PurchaseHeaderBaseModel. */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_challan_register', version: true })
export class PurchaseChallanRegisterModel extends PurchaseHeaderBaseModel<IPurchaseChallanRegister> implements IPurchaseChallanRegister {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare purchase_challan_register_code: number;

  @Column(DataType.STRING(30))
  declare purchase_challan_no: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare purchase_challan_date: string;

  @Column(DataType.UUID)
  declare purchase_order_register_id: string | null;
}

/** purchasemgmt.purchase_challan_register_details (client PurchaseChallanRegisterDetails). */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_challan_register_details' })
export class PurchaseChallanRegisterDetailsModel extends PurchaseLotLineBaseModel<IPurchaseChallanRegisterDetails> implements IPurchaseChallanRegisterDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare purchase_challan_register_id: string;

  @Column(DataType.UUID)
  declare purchase_order_register_details_id: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare is_consignment: boolean;
}
