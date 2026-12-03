export type SubscriptionPlanId = 'free' | 'pro_monthly' | 'pro_annual';

export type SubscriptionStatus =
  | 'free'
  | 'trialing'
  | 'active'
  | 'grace_period'
  | 'past_due'
  | 'canceled'
  | 'expired';

export type EntitlementFeatureKey =
  | 'core_workspace'
  | 'advanced_analytics'
  | 'extended_insights'
  | 'extra_themes'
  | 'advanced_training_programs'
  | 'exclusive_cosmetics'
  | 'bonus_challenges';

export interface SubscriptionPlanDefinition {
  id: SubscriptionPlanId;
  name: string;
  billingInterval: 'none' | 'monthly' | 'annual';
  summary: string;
  entitlements: readonly EntitlementFeatureKey[];
}

export interface SubscriptionRecord {
  planId: SubscriptionPlanId;
  status: SubscriptionStatus;
  currentPeriodEnd: string | null;
  gracePeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  provider?: string | null;
}

export interface EntitlementDecision {
  allowed: boolean;
  reason: 'open_access' | 'plan_entitled' | 'grace_access' | 'requires_upgrade';
  planId: SubscriptionPlanId;
  status: SubscriptionStatus;
}

/**
 * Current STRYVEN policy: all existing application modules and progression systems
 * remain 100% open to every signed-in Hunter with zero paywalls.
 * Set to false only when a billing provider and server-verified tier gates are launched.
 */
export const CURRENT_RELEASE_ALL_FEATURES_OPEN = true;

export const DEFAULT_SUBSCRIPTION_RECORD: SubscriptionRecord = {
  planId: 'free',
  status: 'free',
  currentPeriodEnd: null,
  gracePeriodEnd: null,
  cancelAtPeriodEnd: false,
  provider: null,
};

export const SUBSCRIPTION_PLANS: Record<SubscriptionPlanId, SubscriptionPlanDefinition> = {
  free: {
    id: 'free',
    name: 'Hunter Core',
    billingInterval: 'none',
    summary: 'Full access to all 8 core STRYVEN modules, 6-day training, quests, streak system, and leaderboard.',
    entitlements: ['core_workspace'],
  },
  pro_monthly: {
    id: 'pro_monthly',
    name: 'Hunter Ascended Monthly',
    billingInterval: 'monthly',
    summary: 'Future optional monthly tier for extended analytics insights, seasonal cosmetics, and advanced templates.',
    entitlements: [
      'core_workspace',
      'advanced_analytics',
      'extended_insights',
      'extra_themes',
      'advanced_training_programs',
      'exclusive_cosmetics',
      'bonus_challenges',
    ],
  },
  pro_annual: {
    id: 'pro_annual',
    name: 'Hunter Ascended Annual',
    billingInterval: 'annual',
    summary: 'Future optional annual tier matching Hunter Ascended Monthly entitlements.',
    entitlements: [
      'core_workspace',
      'advanced_analytics',
      'extended_insights',
      'extra_themes',
      'advanced_training_programs',
      'exclusive_cosmetics',
      'bonus_challenges',
    ],
  },
};

function isTimestampInFuture(isoTimestamp: string | null, nowMs: number): boolean {
  if (!isoTimestamp) return false;
  const parsed = Date.parse(isoTimestamp);
  return Number.isFinite(parsed) && parsed > nowMs;
}

export function shouldGrantGraceAccess(record: SubscriptionRecord, nowMs = Date.now()): boolean {
  if (record.status === 'grace_period') {
    return record.gracePeriodEnd ? isTimestampInFuture(record.gracePeriodEnd, nowMs) : true;
  }
  if (record.status === 'past_due') {
    return isTimestampInFuture(record.gracePeriodEnd, nowMs);
  }
  if (record.status === 'canceled') {
    return isTimestampInFuture(record.currentPeriodEnd, nowMs);
  }
  return false;
}

export function isSubscriptionEntitled(record: SubscriptionRecord, nowMs = Date.now()): boolean {
  if (record.planId === 'free') return false;
  if (record.status === 'active' || record.status === 'trialing') {
    if (!record.currentPeriodEnd) return true;
    return isTimestampInFuture(record.currentPeriodEnd, nowMs) || shouldGrantGraceAccess(record, nowMs);
  }
  return shouldGrantGraceAccess(record, nowMs);
}

export function resolveFeatureEntitlement(
  feature: EntitlementFeatureKey,
  record: SubscriptionRecord = DEFAULT_SUBSCRIPTION_RECORD,
  options: { nowMs?: number; openAccessOverride?: boolean } = {},
): EntitlementDecision {
  const openAccess = options.openAccessOverride ?? CURRENT_RELEASE_ALL_FEATURES_OPEN;
  if (openAccess || feature === 'core_workspace') {
    return {
      allowed: true,
      reason: 'open_access',
      planId: record.planId,
      status: record.status,
    };
  }

  const nowMs = options.nowMs ?? Date.now();
  const plan = SUBSCRIPTION_PLANS[record.planId] ?? SUBSCRIPTION_PLANS.free;
  const hasFeatureInPlan = plan.entitlements.includes(feature);

  if (!hasFeatureInPlan || !isSubscriptionEntitled(record, nowMs)) {
    return {
      allowed: false,
      reason: 'requires_upgrade',
      planId: record.planId,
      status: record.status,
    };
  }

  return {
    allowed: true,
    reason: record.status === 'active' || record.status === 'trialing' ? 'plan_entitled' : 'grace_access',
    planId: record.planId,
    status: record.status,
  };
}

export function resolveAllEntitlements(
  record: SubscriptionRecord = DEFAULT_SUBSCRIPTION_RECORD,
  options: { nowMs?: number; openAccessOverride?: boolean } = {},
): Record<EntitlementFeatureKey, EntitlementDecision> {
  const keys: EntitlementFeatureKey[] = [
    'core_workspace',
    'advanced_analytics',
    'extended_insights',
    'extra_themes',
    'advanced_training_programs',
    'exclusive_cosmetics',
    'bonus_challenges',
  ];

  return Object.fromEntries(
    keys.map((key) => [key, resolveFeatureEntitlement(key, record, options)]),
  ) as Record<EntitlementFeatureKey, EntitlementDecision>;
}
