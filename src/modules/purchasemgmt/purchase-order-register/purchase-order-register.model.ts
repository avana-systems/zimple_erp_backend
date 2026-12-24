import { Column, DataType, Table } from 'sequelize-typescript';
import { PricedTier } from '../../inventorymgmt/item-price-tier/item-price-tier.util';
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

  @Column(DataType.INTEGER)
  declare payment_terms_days: number | null;

  @Column(DataType.STRING(100))
  declare payment_terms: string | null;
}

/** purchasemgmt.purchase_order_register_details (client PurchaseOrderRegisterDetails). */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_order_register_details' })
export class PurchaseOrderRegisterDetailsModel extends PurchaseLineBaseModel<IPurchaseOrderRegisterDetails> implements IPurchaseOrderRegisterDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare purchase_order_register_id: string;

  @Column(DataType.JSONB)
  declare sale_price_tiers: PricedTier[] | null;

  @Column(DataType.DATE)
  declare sale_price_tiers_applied_at: Date | null;
}
