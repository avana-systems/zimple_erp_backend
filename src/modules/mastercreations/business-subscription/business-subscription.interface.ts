export enum SubscriptionStatus {
  Trialing = 'trialing',
  Active = 'active',
  PastDue = 'past_due',
  Suspended = 'suspended',
  Cancelled = 'cancelled',
  Expired = 'expired',
}

/** Statuses that count as "the" current subscription (one per business, enforced by a partial unique index). */
export const LIVE_SUBSCRIPTION_STATUSES = [
  SubscriptionStatus.Trialing,
  SubscriptionStatus.Active,
  SubscriptionStatus.PastDue,
  SubscriptionStatus.Suspended,
];

export type BillingCycle = 'monthly' | 'yearly';

/** Limits enforced per plan. Feature modules register a usage counter for each (Phase 2: employees, locations). */
export type PlanLimit = 'users' | 'locations' | 'legal_entities';

/** mastercreations.business_subscription row. */
export interface IBusinessSubscription {
  id: string;
  business_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  billing_cycle: BillingCycle;
  trial_ends_at: Date | null;
  current_period_start: Date;
  current_period_end: Date | null;
  grace_until: Date | null;
  cancelled_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export type IBusinessSubscriptionCreation = Pick<IBusinessSubscription, 'business_id' | 'plan_id' | 'status' | 'billing_cycle'> &
  Partial<Pick<IBusinessSubscription, 'trial_ends_at' | 'current_period_end'>>;

export interface SubscriptionOverview {
  id: string;
  status: SubscriptionStatus;
  billing_cycle: BillingCycle;
  trial_ends_at: Date | null;
  current_period_end: Date | null;
  plan: { plan_code: string; plan_name: string; features: string[] };
  limits: Record<PlanLimit, number | null>;
  usage: Partial<Record<PlanLimit, number>>;
}
