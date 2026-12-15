import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRankCelebrationKey, evaluateRankUpTransition } from './rankUp';

test('evaluateRankUpTransition triggers strictly on upward rank progression', () => {
  const res = evaluateRankUpTransition({
    prevXp: 350,
    nextXp: 420,
    userId: 'user-1',
    cloudRequired: true,
    cloudLoaded: true,
  });
  assert.equal(res.shouldCelebrate, true);
  assert.equal(res.previousRank.id, 'E');
  assert.equal(res.currentRank.id, 'F');
  assert.equal(res.key, 'user-1:F');
});

test('evaluateRankUpTransition blocks celebration during hydration or before cloud sync load', () => {
  const hydrating = evaluateRankUpTransition({
    prevXp: 0,
    nextXp: 2500,
    userId: 'user-1',
    isHydrating: true,
  });
  assert.equal(hydrating.shouldCelebrate, false);

  const preCloud = evaluateRankUpTransition({
    prevXp: 0,
    nextXp: 2500,
    userId: 'user-1',
    cloudRequired: true,
    cloudLoaded: false,
  });
  assert.equal(preCloud.shouldCelebrate, false);
});

test('evaluateRankUpTransition blocks same-rank gains, regressions, and duplicate celebrations', () => {
  const sameRank = evaluateRankUpTransition({ prevXp: 500, nextXp: 900, userId: 'u1' });
  assert.equal(sameRank.shouldCelebrate, false);

  const downgrade = evaluateRankUpTransition({ prevXp: 1500, nextXp: 900, userId: 'u1' });
  assert.equal(downgrade.shouldCelebrate, false);

  const celebrated = new Set([buildRankCelebrationKey('u1', 'D')]);
  const duplicate = evaluateRankUpTransition({
    prevXp: 1100,
    nextXp: 1250,
    userId: 'u1',
    celebratedKeys: celebrated,
  });
  assert.equal(duplicate.shouldCelebrate, false);
});
