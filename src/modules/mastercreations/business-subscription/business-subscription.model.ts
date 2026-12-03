import { BelongsTo, Column, DataType, Default, Table } from 'sequelize-typescript';
import { BaseModel } from '../../../common/models/base.model';
import { CentralDataPlanModel } from '../../main/central-data-plan/central-data-plan.model';
import {
  BillingCycle,
  IBusinessSubscription,
  IBusinessSubscriptionCreation,
  SubscriptionStatus,
} from './business-subscription.interface';

/** mastercreations.business_subscription — a business's plan; at most one live row per business. */
@Table({ schema: 'mastercreations', tableName: 'business_subscription' })
export class BusinessSubscriptionModel
  extends BaseModel<IBusinessSubscription, IBusinessSubscriptionCreation>
  implements IBusinessSubscription
{
  @Column({ type: DataType.UUID, allowNull: false })
  declare business_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare plan_id: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare status: SubscriptionStatus;

  @Default('monthly')
  @Column({ type: DataType.TEXT, allowNull: false })
  declare billing_cycle: BillingCycle;

  @Column(DataType.DATE)
  declare trial_ends_at: Date | null;

  @Default(DataType.NOW)
  @Column({ type: DataType.DATE, allowNull: false })
  declare current_period_start: Date;

  @Column(DataType.DATE)
  declare current_period_end: Date | null;

  @Column(DataType.DATE)
  declare grace_until: Date | null;

  @Column(DataType.DATE)
  declare cancelled_at: Date | null;

  @BelongsTo(() => CentralDataPlanModel, 'plan_id')
  declare plan?: CentralDataPlanModel;
}
