import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Transaction } from 'sequelize';
import { CentralDataPlanModel } from '../../main/central-data-plan/central-data-plan.model';
import {
  BillingCycle,
  LIVE_SUBSCRIPTION_STATUSES,
  PlanLimit,
  SubscriptionOverview,
  SubscriptionStatus,
} from './business-subscription.interface';
import { BusinessSubscriptionModel } from './business-subscription.model';

const LIMIT_COLUMN: Record<PlanLimit, 'max_users' | 'max_locations' | 'max_legal_entities'> = {
  users: 'max_users',
  locations: 'max_locations',
  legal_entities: 'max_legal_entities',
};

type UsageCounter = (businessId: string, transaction?: Transaction) => Promise<number>;
type LiveSubscription = BusinessSubscriptionModel & { plan: CentralDataPlanModel };

@Injectable()
export class BusinessSubscriptionService {
  /** Registered by feature modules: how to count current usage of a limit (Phase 2: employee_master, location_master). */
  private readonly usageCounters = new Map<PlanLimit, UsageCounter>();

  constructor(
    @InjectModel(BusinessSubscriptionModel) private readonly subscriptionModel: typeof BusinessSubscriptionModel,
  ) {}

  registerUsageCounter(limit: PlanLimit, counter: UsageCounter) {
    this.usageCounters.set(limit, counter);
  }

  startTrial(businessId: string, plan: CentralDataPlanModel, billingCycle: BillingCycle, transaction?: Transaction) {
    const hasTrial = plan.trial_days > 0;
    const trialEnds = new Date(Date.now() + plan.trial_days * 86_400_000);

    return this.subscriptionModel.create(
      {
        business_id: businessId,
        plan_id: plan.id,
        status: hasTrial ? SubscriptionStatus.Trialing : SubscriptionStatus.Active,
        billing_cycle: billingCycle,
        trial_ends_at: hasTrial ? trialEnds : null,
        current_period_end: hasTrial ? trialEnds : null,
      },
      { transaction },
    );
  }

  async getLive(businessId: string, transaction?: Transaction): Promise<LiveSubscription> {
    const sub = await this.subscriptionModel.findOne({
      where: { business_id: businessId, status: { [Op.in]: LIVE_SUBSCRIPTION_STATUSES } },
      include: [CentralDataPlanModel],
      transaction,
    });

    if (!sub) throw new NotFoundException({ message: 'No active subscription', details: { code: 'NO_SUBSCRIPTION' } });

    return sub as LiveSubscription;
  }

  /** Current plan, effective status (an elapsed trial reads as "expired"), limits and usage. */
  async getOverview(businessId: string): Promise<SubscriptionOverview> {
    const sub = await this.getLive(businessId);
    const usage: SubscriptionOverview['usage'] = {};

    for (const [limit, counter] of this.usageCounters) usage[limit] = await counter(businessId);

    return {
      id: sub.id,
      status: this.effectiveStatus(sub),
      billing_cycle: sub.billing_cycle,
      trial_ends_at: sub.trial_ends_at,
      current_period_end: sub.current_period_end,
      plan: { plan_code: sub.plan.plan_code, plan_name: sub.plan.plan_name, features: sub.plan.features },
      limits: {
        users: sub.plan.max_users,
        locations: sub.plan.max_locations,
        legal_entities: sub.plan.max_legal_entities,
      },
      usage,
    };
  }

  /**
   * Throws 403 PLAN_LIMIT_REACHED if adding `adding` more would exceed the plan.
   * Call inside the same transaction that creates the record (e.g. creating a location or employee).
   */
  async assertWithinLimit(businessId: string, limit: PlanLimit, adding = 1, transaction?: Transaction): Promise<void> {
    const sub = await this.getLive(businessId, transaction);
    const max = sub.plan[LIMIT_COLUMN[limit]];
    const counter = this.usageCounters.get(limit);

    if (max === null || !counter) return;

    const used = await counter(businessId, transaction);

    if (used + adding > max) {
      throw new ForbiddenException({
        message: `Your plan allows ${max} ${limit.replace('_', ' ')}. Upgrade to add more.`,
        details: { code: 'PLAN_LIMIT_REACHED', limit, max, used },
      });
    }
  }

  async hasFeature(businessId: string, feature: string): Promise<boolean> {
    return (await this.getLive(businessId)).plan.features.includes(feature);
  }

  private effectiveStatus(sub: BusinessSubscriptionModel): SubscriptionStatus {
    if (sub.status === SubscriptionStatus.Trialing && sub.trial_ends_at && sub.trial_ends_at <= new Date()) {
      return SubscriptionStatus.Expired;
    }

    return sub.status;
  }
}
