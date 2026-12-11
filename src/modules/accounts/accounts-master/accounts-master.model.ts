import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IAccountsMaster, IAccountsMasterCreation } from './accounts-master.interface';

/** accounts.accounts_master — a ledger account (client AccountsMaster). Suppliers are accounts in Sundry Creditors. */
@Table({ schema: 'accounts', tableName: 'accounts_master', version: true })
export class AccountsMasterModel extends BusinessBaseModel<IAccountsMaster, IAccountsMasterCreation> implements IAccountsMaster {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare accounts_master_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare acc_name: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare accounts_group_id: string;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare acc_bill_wise: boolean;

  @Default(0)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare acc_cred_period: number;

  @Column(DataType.DECIMAL(18, 2))
  declare acc_cred_limit: string | null;

  @Column(DataType.TEXT)
  declare acc_add1: string | null;

  @Column(DataType.TEXT)
  declare acc_add2: string | null;

  @Column(DataType.TEXT)
  declare acc_city: string | null;

  @Column(DataType.STRING(6))
  declare acc_pincode: string | null;

  @Column(DataType.CHAR(2))
  declare acc_state_code: string | null;

  @Column(DataType.CHAR(15))
  declare acc_gstin: string | null;

  @Column(DataType.CHAR(10))
  declare acc_pan: string | null;

  @Column(DataType.STRING(15))
  declare acc_mob: string | null;

  @Column(DataType.STRING(15))
  declare acc_phone: string | null;

  @Column(DataType.CITEXT)
  declare acc_email: string | null;

  /** Supplier tier label for purchase screens, e.g. "Key FMCG Distributor". */
  @Column(DataType.STRING(60))
  declare acc_supplier_tier: string | null;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare acc_opp_bal: string;

  @Default('Cr')
  @Column({ type: DataType.STRING(2), allowNull: false })
  declare acc_opp_bal_type: 'Dr' | 'Cr';

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
