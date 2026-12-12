import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { shouldPreferCloudWorkoutPlan } from './workoutPlanSync.ts';

describe('shouldPreferCloudWorkoutPlan', () => {
  it('uses the cloud plan when the device has no local exercises', () => {
    assert.equal(shouldPreferCloudWorkoutPlan({
      cloudHasRecord: true, localHasContent: false, cloudUpdatedAt: 100, localUpdatedAt: 0,
    }), true);
  });

  it('uses a newer cloud plan instead of a stale local cache', () => {
    assert.equal(shouldPreferCloudWorkoutPlan({
      cloudHasRecord: true, localHasContent: true, cloudUpdatedAt: 200, localUpdatedAt: 100,
    }), true);
  });

  it('preserves newer local edits until they can be uploaded', () => {
    assert.equal(shouldPreferCloudWorkoutPlan({
      cloudHasRecord: true, localHasContent: true, cloudUpdatedAt: 100, localUpdatedAt: 200,
    }), false);
  });

  it('does not replace a meaningful local plan with an undated empty cloud record', () => {
    assert.equal(shouldPreferCloudWorkoutPlan({
      cloudHasRecord: true, localHasContent: true, cloudUpdatedAt: 0, localUpdatedAt: 0,
    }), false);
  });

  it('keeps local data when no cloud plan exists', () => {
    assert.equal(shouldPreferCloudWorkoutPlan({
      cloudHasRecord: false, localHasContent: true, cloudUpdatedAt: 0, localUpdatedAt: 10,
    }), false);
  });
});
