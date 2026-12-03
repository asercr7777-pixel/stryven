import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CURRENT_RELEASE_ALL_FEATURES_OPEN,
  DEFAULT_SUBSCRIPTION_RECORD,
  SUBSCRIPTION_PLANS,
  isSubscriptionEntitled,
  resolveAllEntitlements,
  resolveFeatureEntitlement,
  shouldGrantGraceAccess,
  type SubscriptionRecord,
} from './entitlements.ts';

const NOW = Date.parse('2026-11-19T12:00:00.000Z');
const FUTURE = '2026-12-19T12:00:00.000Z';
const PAST = '2026-10-19T12:00:00.000Z';

describe('entitlements open-access release guard', () => {
  it('keeps all current STRYVEN features 100% open by default', () => {
    assert.equal(CURRENT_RELEASE_ALL_FEATURES_OPEN, true);
    const all = resolveAllEntitlements(DEFAULT_SUBSCRIPTION_RECORD, { nowMs: NOW });
    for (const [feature, decision] of Object.entries(all)) {
      assert.equal(decision.allowed, true, `${feature} must stay unlocked in current open release`);
      assert.equal(decision.reason, 'open_access');
    }
  });

  it('defines free, pro_monthly, and pro_annual plans cleanly', () => {
    assert.equal(SUBSCRIPTION_PLANS.free.billingInterval, 'none');
    assert.equal(SUBSCRIPTION_PLANS.pro_monthly.billingInterval, 'monthly');
    assert.equal(SUBSCRIPTION_PLANS.pro_annual.billingInterval, 'annual');
  });
});

describe('entitlements lifecycle & grace resolution when enforcement flag is enabled', () => {
  it('grants active and trialing pro plans while gating free tier on paid-only keys', () => {
    const freeDecision = resolveFeatureEntitlement('advanced_analytics', DEFAULT_SUBSCRIPTION_RECORD, {
      nowMs: NOW,
      openAccessOverride: false,
    });
    assert.equal(freeDecision.allowed, false);
    assert.equal(freeDecision.reason, 'requires_upgrade');

    const coreOnFree = resolveFeatureEntitlement('core_workspace', DEFAULT_SUBSCRIPTION_RECORD, {
      nowMs: NOW,
      openAccessOverride: false,
    });
    assert.equal(coreOnFree.allowed, true);
    assert.equal(coreOnFree.reason, 'open_access');

    const proActive: SubscriptionRecord = {
      planId: 'pro_monthly',
      status: 'active',
      currentPeriodEnd: FUTURE,
      gracePeriodEnd: null,
      cancelAtPeriodEnd: false,
      provider: 'stripe',
    };
    const proDecision = resolveFeatureEntitlement('advanced_analytics', proActive, {
      nowMs: NOW,
      openAccessOverride: false,
    });
    assert.equal(proDecision.allowed, true);
    assert.equal(proDecision.reason, 'plan_entitled');
  });

  it('handles grace_period, past_due, canceled, and expired transitions deterministically', () => {
    const graceValid: SubscriptionRecord = {
      planId: 'pro_monthly',
      status: 'grace_period',
      currentPeriodEnd: PAST,
      gracePeriodEnd: FUTURE,
      cancelAtPeriodEnd: false,
    };
    assert.equal(shouldGrantGraceAccess(graceValid, NOW), true);
    assert.equal(isSubscriptionEntitled(graceValid, NOW), true);
    assert.equal(
      resolveFeatureEntitlement('extra_themes', graceValid, { nowMs: NOW, openAccessOverride: false }).reason,
      'grace_access',
    );

    const pastDueExpired: SubscriptionRecord = {
      planId: 'pro_annual',
      status: 'past_due',
      currentPeriodEnd: PAST,
      gracePeriodEnd: PAST,
      cancelAtPeriodEnd: false,
    };
    assert.equal(shouldGrantGraceAccess(pastDueExpired, NOW), false);
    assert.equal(isSubscriptionEntitled(pastDueExpired, NOW), false);

    const canceledRemainingPeriod: SubscriptionRecord = {
      planId: 'pro_monthly',
      status: 'canceled',
      currentPeriodEnd: FUTURE,
      gracePeriodEnd: null,
      cancelAtPeriodEnd: true,
    };
    assert.equal(isSubscriptionEntitled(canceledRemainingPeriod, NOW), true);

    const expired: SubscriptionRecord = {
      planId: 'pro_annual',
      status: 'expired',
      currentPeriodEnd: PAST,
      gracePeriodEnd: PAST,
      cancelAtPeriodEnd: true,
    };
    assert.equal(isSubscriptionEntitled(expired, NOW), false);
    assert.equal(
      resolveFeatureEntitlement('bonus_challenges', expired, { nowMs: NOW, openAccessOverride: false }).reason,
      'requires_upgrade',
    );
  });
});
