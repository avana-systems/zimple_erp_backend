import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { CustomerTier, CustomerType, ICustomerMaster, ICustomerMasterCreation } from './customer-master.interface';

/** customermgmt.customer_master — customers (client CustomerMaster); credit customers get a ledger under Sundry Debtors. */
@Table({ schema: 'customermgmt', tableName: 'customer_master', version: true })
export class CustomerMasterModel extends BusinessBaseModel<ICustomerMaster, ICustomerMasterCreation> implements ICustomerMaster {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare customer_master_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare customer_name: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare customer_contact_person: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare customer_account_id: string | null;

  @Column({ type: DataType.STRING(16), allowNull: true })
  declare customer_phone: string | null;

  @Column({ type: DataType.STRING(16), allowNull: true })
  declare customer_whatsapp: string | null;

  /** "Same as Phone": customer_whatsapp then mirrors customer_phone. */
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true })
  declare customer_is_whatsapp_same: boolean;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare customer_add1: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare customer_add2: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare customer_city: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare customer_district: string | null;

  @Column({ type: DataType.STRING(6), allowNull: true })
  declare customer_pincode: string | null;

  @Column({ type: DataType.CHAR(2), allowNull: true })
  declare customer_state_code: string | null;

  @Column({ type: DataType.CHAR(15), allowNull: true })
  declare customer_gstin: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare customer_gstin_status: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare customer_gstin_taxpayer_type: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare customer_gstin_legal_name: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare customer_gstin_verified_at: Date | null;

  @Column({ type: DataType.DECIMAL(10, 7), allowNull: true })
  declare customer_glos_lat: string | null;

  @Column({ type: DataType.DECIMAL(10, 7), allowNull: true })
  declare customer_glos_lang: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare customer_email: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare customer_ebill_auto: boolean;

  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'b2c_retail' })
  declare customer_type: CustomerType;

  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'standard' })
  declare customer_tier: CustomerTier;

  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 })
  declare customer_loyalty_points: number;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare customer_allow_credit: boolean;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare customer_credit_limit: string | null;

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare customer_credit_days: number;

  @Column({ type: DataType.DATEONLY, allowNull: true })
  declare customer_birthdate: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: true })
  declare customer_anniversary: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare customer_location_id: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_active: boolean;

  declare version: number;
}
