import { Column, DataType, Table } from 'sequelize-typescript';
import { PurchaseHeaderBaseModel, PurchaseLotLineBaseModel } from '../purchase-document/purchase-document.model';
import { IPurchaseChallanReturnRegister, IPurchaseChallanReturnRegisterDetails } from './purchase-challan-return-register.interface';

/** purchasemgmt.purchase_challan_return_register (client PurchaseChallanReturnRegister). Shared columns come from PurchaseHeaderBaseModel. */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_challan_return_register', version: true })
export class PurchaseChallanReturnRegisterModel extends PurchaseHeaderBaseModel<IPurchaseChallanReturnRegister> implements IPurchaseChallanReturnRegister {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare purchase_challan_return_register_code: number;

  @Column(DataType.STRING(30))
  declare purchase_challan_return_no: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare purchase_challan_return_date: string;

  @Column(DataType.UUID)
  declare purchase_challan_register_id: string | null;
}

/** purchasemgmt.purchase_challan_return_register_details (client PurchaseChallanReturnRegisterDetails). */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_challan_return_register_details' })
export class PurchaseChallanReturnRegisterDetailsModel extends PurchaseLotLineBaseModel<IPurchaseChallanReturnRegisterDetails> implements IPurchaseChallanReturnRegisterDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare purchase_challan_return_register_id: string;

  @Column(DataType.UUID)
  declare purchase_challan_register_details_id: string | null;
}
