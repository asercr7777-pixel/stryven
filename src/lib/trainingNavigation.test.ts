import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampWorkoutDayIndex,
  getAdjacentWorkoutDayIndex,
  getWorkoutDayBoundary,
  parseWorkoutSessionState,
  serializeWorkoutSessionState,
} from './trainingNavigation.ts';

describe('trainingNavigation boundaries and adjacent stepping', () => {
  it('handles first and last day boundaries without wrapping or inventing days', () => {
    assert.deepEqual(getWorkoutDayBoundary(0, 6), {
      active: 0,
      isFirst: true,
      isLast: false,
      hasPrevious: false,
      hasNext: true,
    });
    assert.deepEqual(getWorkoutDayBoundary(5, 6), {
      active: 5,
      isFirst: false,
      isLast: true,
      hasPrevious: true,
      hasNext: false,
    });
    assert.deepEqual(getWorkoutDayBoundary(2, 6), {
      active: 2,
      isFirst: false,
      isLast: false,
      hasPrevious: true,
      hasNext: true,
    });
  });

  it('moves forward from first day and backward from last day within bounds', () => {
    assert.equal(getAdjacentWorkoutDayIndex(0, 1, 6), 1);
    assert.equal(getAdjacentWorkoutDayIndex(0, -1, 6), 0);
    assert.equal(getAdjacentWorkoutDayIndex(5, -1, 6), 4);
    assert.equal(getAdjacentWorkoutDayIndex(5, 1, 6), 5);
  });

  it('supports repeated multi-day transitions and clamps invalid indices', () => {
    let current = 0;
    current = getAdjacentWorkoutDayIndex(current, 1, 6); // 1
    current = getAdjacentWorkoutDayIndex(current, 1, 6); // 2
    current = getAdjacentWorkoutDayIndex(current, -1, 6); // 1
    current = clampWorkoutDayIndex(4, 6); // direct Day 5
    current = getAdjacentWorkoutDayIndex(current, 1, 6); // 5 (Day 6)
    assert.equal(current, 5);
    assert.equal(clampWorkoutDayIndex(-3, 6), 0);
    assert.equal(clampWorkoutDayIndex(99, 6), 5);
  });

  it('supports full sequential sweep across all 6 days forward and backward', () => {
    let idx = 0;
    const forwardVisited: number[] = [idx];
    for (let step = 0; step < 5; step++) {
      idx = getAdjacentWorkoutDayIndex(idx, 1, 6);
      forwardVisited.push(idx);
    }
    assert.deepEqual(forwardVisited, [0, 1, 2, 3, 4, 5]);
    assert.equal(getWorkoutDayBoundary(idx, 6).hasNext, false);

    const backwardVisited: number[] = [];
    for (let step = 0; step < 5; step++) {
      idx = getAdjacentWorkoutDayIndex(idx, -1, 6);
      backwardVisited.push(idx);
    }
    assert.deepEqual(backwardVisited, [4, 3, 2, 1, 0]);
    assert.equal(getWorkoutDayBoundary(idx, 6).hasPrevious, false);
  });
});

describe('trainingNavigation session state persistence across refresh', () => {
  it('preserves selected day across refresh even when timer is idle', () => {
    const raw = serializeWorkoutSessionState({ active: 3, elapsed: 0, startedAt: null }, 6);
    assert.ok(raw !== null);
    assert.deepEqual(parseWorkoutSessionState(raw, 6), {
      active: 3,
      elapsed: 0,
      startedAt: null,
    });
  });

  it('preserves selected day alongside running or paused timer values', () => {
    const startedAt = 1_700_000_000_000;
    const raw = serializeWorkoutSessionState({ active: 4, elapsed: 125, startedAt }, 6);
    assert.ok(raw !== null);
    assert.deepEqual(parseWorkoutSessionState(raw, 6), {
      active: 4,
      elapsed: 125,
      startedAt,
    });
  });

  it('returns null only when resting cleanly at Day 1 with zero elapsed time and handles corrupt storage safely', () => {
    assert.equal(serializeWorkoutSessionState({ active: 0, elapsed: 0, startedAt: null }, 6), null);
    assert.deepEqual(parseWorkoutSessionState('{invalid', 6), {
      active: 0,
      elapsed: 0,
      startedAt: null,
    });
    assert.deepEqual(parseWorkoutSessionState('{"active":99,"elapsed":-5}', 6), {
      active: 0,
      elapsed: 0,
      startedAt: null,
    });
  });
});
