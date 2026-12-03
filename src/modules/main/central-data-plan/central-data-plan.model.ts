import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BaseModel } from '../../../common/models/base.model';
import { ICentralDataPlan } from './central-data-plan.interface';

/** main.central_data_plan — SaaS subscription plans (platform-owned central data). */
@Table({ schema: 'main', tableName: 'central_data_plan' })
export class CentralDataPlanModel extends BaseModel<ICentralDataPlan> implements ICentralDataPlan {
  @Column({ type: DataType.STRING(30), allowNull: false, unique: true })
  declare plan_code: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare plan_name: string;

  @Column(DataType.TEXT)
  declare plan_description: string | null;

  @Column({ type: DataType.CHAR(3), allowNull: false })
  declare currency_code: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare price_monthly: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare price_yearly: string;

  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare trial_days: number;

  @Column(DataType.INTEGER)
  declare max_users: number | null;

  @Column(DataType.INTEGER)
  declare max_locations: number | null;

  @Column(DataType.INTEGER)
  declare max_legal_entities: number | null;

  @Column(DataType.INTEGER)
  declare max_storage_mb: number | null;

  @Default([])
  @Column({ type: DataType.JSONB, allowNull: false })
  declare features: string[];

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_public: boolean;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  @Default(0)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare sort_order: number;
}
