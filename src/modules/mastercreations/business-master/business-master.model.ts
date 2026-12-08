import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BaseModel } from '../../../common/models/base.model';
import {
  BusinessStatus,
  IBusinessMaster,
  IBusinessMasterCreation,
  IndustryCategory,
  PosCounterRange,
} from './business-master.interface';

/**
 * mastercreations.business_master — one business owned by an owner (client BusinessMaster).
 * The root of tenant isolation: every business-owned table carries business_id.
 * business_master_code is a DB identity (never set by the app); policy columns default in the DB.
 */
@Table({ schema: 'mastercreations', tableName: 'business_master' })
export class BusinessMasterModel extends BaseModel<IBusinessMaster, IBusinessMasterCreation> implements IBusinessMaster {
  // GENERATED ALWAYS AS IDENTITY: left nullable here so Sequelize omits it on insert; Postgres fills it.
  @Column(DataType.INTEGER)
  declare business_master_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare owner_id: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare business_name: string;

  @Column(DataType.CITEXT)
  declare email: string | null;

  @Column(DataType.STRING(15))
  declare mobile: string | null;

  @Column(DataType.STRING(15))
  declare whatsapp: string | null;

  @Column(DataType.TEXT)
  declare address1: string | null;

  @Column(DataType.TEXT)
  declare address2: string | null;

  @Column(DataType.TEXT)
  declare city: string | null;

  @Column(DataType.STRING(6))
  declare pin: string | null;

  @Column(DataType.TEXT)
  declare district: string | null;

  @Column(DataType.CHAR(2))
  declare state_code: string | null;

  @Default('India')
  @Column({ type: DataType.TEXT, allowNull: false })
  declare country: string;

  @Column(DataType.TEXT)
  declare industry_category: IndustryCategory | null;

  @Column(DataType.TEXT)
  declare pos_counter_range: PosCounterRange | null;

  @Column(DataType.DATE)
  declare setup_completed_at: Date | null;

  @Default(BusinessStatus.Onboarding)
  @Column({ type: DataType.TEXT, allowNull: false })
  declare status: BusinessStatus;

  @Default('INR')
  @Column({ type: DataType.CHAR(3), allowNull: false })
  declare currency_code: string;

  @Default('Asia/Kolkata')
  @Column({ type: DataType.TEXT, allowNull: false })
  declare time_zone: string;

  @Column(DataType.TEXT)
  declare stock_posting_point: string;

  @Column(DataType.TEXT)
  declare costing_method: string;

  @Column(DataType.TEXT)
  declare batch_pick_rule: string;

  @Column(DataType.TEXT)
  declare negative_stock_policy: string;

  @Column(DataType.TEXT)
  declare offline_stock_policy: string;

  @Column(DataType.BOOLEAN)
  declare cpp_enabled: boolean;

  @Column(DataType.BOOLEAN)
  declare quick_customer_add: boolean;
}
