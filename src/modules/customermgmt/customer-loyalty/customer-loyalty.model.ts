import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import {
  ICustomerLoyaltyLedger,
  ICustomerLoyaltyLedgerCreation,
  ILoyaltySetting,
  ILoyaltySettingCreation,
  LoyaltyEntryType,
} from './customer-loyalty.interface';

/** customermgmt.loyalty_setting — how points are earned and what they are worth (one row per business). */
@Table({ schema: 'customermgmt', tableName: 'loyalty_setting', version: true })
export class LoyaltySettingModel extends BusinessBaseModel<ILoyaltySetting, ILoyaltySettingCreation> implements ILoyaltySetting {
  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_enabled: boolean;

  @Default('1')
  @Column({ type: DataType.DECIMAL(10, 2), allowNull: false })
  declare points_per_100: string;

  @Default('1')
  @Column({ type: DataType.DECIMAL(10, 2), allowNull: false })
  declare point_value: string;

  @Default('2')
  @Column({ type: DataType.DECIMAL(5, 2), allowNull: false })
  declare birthday_multiplier: string;

  @Default(100)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare min_redeem_points: number;

  declare version: number;
}

/** customermgmt.customer_loyalty_ledger — every change to a customer's points. */
@Table({ schema: 'customermgmt', tableName: 'customer_loyalty_ledger' })
export class CustomerLoyaltyLedgerModel
  extends BusinessBaseModel<ICustomerLoyaltyLedger, ICustomerLoyaltyLedgerCreation>
  implements ICustomerLoyaltyLedger
{
  @Column({ type: DataType.UUID, allowNull: false })
  declare customer_master_id: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare entry_type: LoyaltyEntryType;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare points: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare balance_after: number;

  @Column(DataType.DECIMAL(18, 2))
  declare amount: string | null;

  @Column(DataType.UUID)
  declare sales_register_id: string | null;

  @Column(DataType.UUID)
  declare sales_return_register_id: string | null;

  @Column(DataType.TEXT)
  declare note: string | null;
}
