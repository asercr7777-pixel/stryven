import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canClaimLegacyWorkoutData,
  clampWorkoutDayIndex,
  getAdjacentWorkoutDayIndex,
  getWorkoutDayBoundary,
  parseWorkoutSessionState,
  reconcileWorkoutHistoryFromCloud,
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
      running: false,
      restUntil: null,
    });
  });

  it('preserves selected day alongside running or paused timer and restUntil values', () => {
    const startedAt = 1_700_000_000_000;
    const restUntil = 1_700_000_060_000;
    const raw = serializeWorkoutSessionState({ active: 4, elapsed: 125, startedAt, running: true, restUntil }, 6);
    assert.ok(raw !== null);
    assert.deepEqual(parseWorkoutSessionState(raw, 6), {
      active: 4,
      elapsed: 125,
      startedAt,
      running: true,
      restUntil,
    });

    const pausedRaw = serializeWorkoutSessionState({ active: 2, elapsed: 90, startedAt: null, running: true }, 6);
    assert.ok(pausedRaw !== null);
    assert.equal(parseWorkoutSessionState(pausedRaw, 6).running, false);
  });

  it('returns null only when resting cleanly at Day 1 with zero elapsed time and handles corrupt storage safely', () => {
    assert.equal(serializeWorkoutSessionState({ active: 0, elapsed: 0, startedAt: null }, 6), null);
    assert.deepEqual(parseWorkoutSessionState('{invalid', 6), {
      active: 0,
      elapsed: 0,
      startedAt: null,
      running: false,
      restUntil: null,
    });
    assert.deepEqual(parseWorkoutSessionState('{"active":99,"elapsed":-5}', 6), {
      active: 0,
      elapsed: 0,
      startedAt: null,
      running: false,
      restUntil: null,
    });
  });
});

describe('reconcileWorkoutHistoryFromCloud convergence', () => {
  it('clears remotely deleted workouts while keeping only pending unsent local entries', () => {
    const cloudEntry = {
      id: 'ws-cloud-1',
      dayId: 'day-1',
      dayName: 'Day 1',
      startedAt: 1000,
      completedAt: 2000,
      durationSeconds: 1000,
      completedExercises: 4,
      totalExercises: 4,
      exerciseResults: [],
    };
    const deletedRemoteLocalCopy = {
      id: 'ws-deleted-remotely',
      dayId: 'day-2',
      dayName: 'Day 2',
      startedAt: 500,
      completedAt: 1500,
      durationSeconds: 900,
      completedExercises: 3,
      totalExercises: 4,
      exerciseResults: [],
    };
    const pendingLocalEntry = {
      id: 'ws-pending-local',
      dayId: 'day-3',
      dayName: 'Day 3',
      startedAt: 3000,
      completedAt: 4000,
      durationSeconds: 1200,
      completedExercises: 5,
      totalExercises: 5,
      exerciseResults: [],
    };

    const resetCleared = reconcileWorkoutHistoryFromCloud([], [deletedRemoteLocalCopy], new Set());
    assert.equal(resetCleared.length, 0);

    const converged = reconcileWorkoutHistoryFromCloud(
      [cloudEntry],
      [deletedRemoteLocalCopy, pendingLocalEntry, { ...cloudEntry, dayName: 'Stale local copy' }],
      new Set(['ws-pending-local']),
    );
    assert.deepEqual(
      converged.map((e) => e.id),
      ['ws-pending-local', 'ws-cloud-1'],
    );
    assert.equal(converged[1].dayName, 'Day 1');
  });
});

describe('canClaimLegacyWorkoutData cross-account isolation', () => {
  it('allows the first account to claim legacy days + history and blocks subsequent accounts', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };

    assert.equal(canClaimLegacyWorkoutData(storage, 'user-a'), true);
    // Same account migrating history immediately afterward still owns the legacy record
    assert.equal(canClaimLegacyWorkoutData(storage, 'user-a'), true);
    // Second account on the same browser is blocked from inheriting user-a's legacy data
    assert.equal(canClaimLegacyWorkoutData(storage, 'user-b'), false);
    assert.equal(store.get('stryven-six-day-workout-owner-v1'), 'user-a');
  });
});
