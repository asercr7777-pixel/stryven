import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanSupabaseUrl,
  capTaskXp,
  capCustomTaskXp,
  isCanonicalCoreTask,
  resolveCanonicalMainTaskPoints,
  calculateDailyXpAward,
  calculateDisciplineScoreFromTasks,
  sanitizeDayIndex,
  formatTimerClock,
  evaluateRequirement,
  countTodayCompletedQuests,
  countTotalCompletedQuests,
  sanitizeCssHexColor,
  sanitizeMediaUrl,
  sanitizeMediaOrStoragePath,
  formatStreakDays,
  clampSetsCount,
  MAX_CUSTOM_TASKS,
  MAX_CUSTOM_TASK_XP,
  MAX_WORKOUT_SESSION_SECONDS,
  computeElapsedSeconds,
  isMissingRpcError,
  isMissingSchemaError,
  customBgColorStorageKey,
  readScopedCustomBgColor,
  type ProgressionSnapshot,
} from './progression.ts';
import { BOSS_CHALLENGES } from '../data/challenges.ts';
import { DAILY_CHALLENGES, recentHistory } from '../data/tasks.ts';

describe('cleanSupabaseUrl', () => {
  it('strips trailing slashes and accidental /rest/v1/ path', () => {
    assert.equal(cleanSupabaseUrl('https://abc.supabase.co/rest/v1/'), 'https://abc.supabase.co');
    assert.equal(cleanSupabaseUrl('  https://abc.supabase.co/rest/v1  '), 'https://abc.supabase.co');
    assert.equal(cleanSupabaseUrl('https://abc.supabase.co///'), 'https://abc.supabase.co');
  });

  it('returns empty string for undefined or blank input', () => {
    assert.equal(cleanSupabaseUrl(undefined), '');
    assert.equal(cleanSupabaseUrl('   '), '');
  });
});

describe('capTaskXp', () => {
  it('clamps task XP strictly between 0 and 200', () => {
    assert.equal(capTaskXp(-50), 0);
    assert.equal(capTaskXp(120.9), 120);
    assert.equal(capTaskXp(500), 200);
    assert.equal(capTaskXp(Number.NaN), 0);
  });
});

describe('calculateDailyXpAward', () => {
  it('enforces the 10,000 daily XP cap', () => {
    const res = calculateDailyXpAward(9950, 100, false, 10000);
    assert.deepEqual(res, { awardedXp: 50, newDailyXp: 10000, capped: true });
  });

  it('awards double XP when boost is active within cap', () => {
    const res = calculateDailyXpAward(100, 150, true, 10000);
    assert.deepEqual(res, { awardedXp: 300, newDailyXp: 400, capped: false });
  });

  it('awards 0 XP once cap is already reached', () => {
    const res = calculateDailyXpAward(10000, 200, true, 10000);
    assert.deepEqual(res, { awardedXp: 0, newDailyXp: 10000, capped: true });
  });
});

describe('calculateDisciplineScoreFromTasks', () => {
  it('counts only enabled core tasks plus custom tasks', () => {
    const core = [
      { id: 'c1', enabled: true },
      { id: 'c2', enabled: true },
      { id: 'c3', enabled: false },
    ];
    const custom = [{ id: 'x1' }, { id: 'x2' }];
    const score = calculateDisciplineScoreFromTasks(
      core,
      { c1: true, c3: true },
      custom,
      { x1: true },
    );
    assert.equal(score, 50);
  });

  it('returns 0 when no tasks exist', () => {
    assert.equal(calculateDisciplineScoreFromTasks([], {}, [], {}), 0);
  });

  it('supports more than 20 unlimited Main Quests cleanly without artificial truncation', () => {
    const core = Array.from({ length: 24 }, (_, idx) => ({
      id: `main_${idx + 1}`,
      enabled: true,
    }));
    const completed = Object.fromEntries(core.slice(0, 18).map((q) => [q.id, true]));
    const score = calculateDisciplineScoreFromTasks(core, completed, [], {});
    assert.equal(score, 75);
  });
});

describe('sanitizeDayIndex and formatTimerClock', () => {
  it('falls back to day 0 for out-of-range indices', () => {
    assert.equal(sanitizeDayIndex(3), 3);
    assert.equal(sanitizeDayIndex(-1), 0);
    assert.equal(sanitizeDayIndex(6), 0);
    assert.equal(sanitizeDayIndex('bad'), 0);
  });

  it('formats hh:mm:ss cleanly', () => {
    assert.equal(formatTimerClock(0), '00:00:00');
    assert.equal(formatTimerClock(3661), '01:01:01');
    assert.equal(formatTimerClock(-10), '00:00:00');
  });
});

describe('evaluateRequirement for Skill Tree and Boss Challenges', () => {
  const zeroSnap: ProgressionSnapshot = {
    xp: 0,
    streak: 0,
    bestStreak: 0,
    workouts: 0,
    trainingMinutes: 0,
    questsCompleted: 0,
    fullClearDays: 0,
  };

  it('keeps multi-condition Boss Challenge and progression requirements locked when snapshot is zero', () => {
    assert.equal(evaluateRequirement({ minXp: 500 }, zeroSnap).unlocked, false);
    assert.equal(evaluateRequirement({ minStreak: 7 }, zeroSnap).unlocked, false);
    for (const boss of BOSS_CHALLENGES) {
      const res = evaluateRequirement(boss.requirement, zeroSnap);
      assert.equal(res.unlocked, false, `${boss.id} should start locked`);
    }
  });

  it('unlocks Iron Vanguard boss challenge only when all three real requirements are met', () => {
    const boss = BOSS_CHALLENGES.find((b) => b.id === 'boss_iron_vanguard')!;
    const partial = evaluateRequirement(boss.requirement, { ...zeroSnap, workouts: 3, trainingMinutes: 60, xp: 900 });
    assert.equal(partial.unlocked, false);
    assert.ok(partial.pct > 80 && partial.pct < 100);

    const complete = evaluateRequirement(boss.requirement, { ...zeroSnap, workouts: 3, trainingMinutes: 60, xp: 1000 });
    assert.equal(complete.unlocked, true);
    assert.equal(complete.pct, 100);
  });

  it('counts completed quests across core and custom maps', () => {
    assert.equal(countTodayCompletedQuests({ a: true, b: false }, { c: true }), 2);
  });

  it('merges prior history days with live today quests without double-counting today or dropping 0-XP quests', () => {
    const withPriorAndLive = countTotalCompletedQuests({
      lastDailyResetDate: '2026-11-18',
      coreCompleted: { q1: true },
      customCompleted: { c1: true },
      history: [
        {
          date: '2026-11-17',
          coreCompleted: { q1: true, q2: true },
          customCompleted: {},
          xpGained: 200,
          pointsGained: 200,
          workoutCompleted: false,
          dungeonCleared: false,
          allMainDone: false,
          disciplineScore: 50,
        },
      ],
    });
    assert.equal(withPriorAndLive, 4);

    const noDoubleCount = countTotalCompletedQuests({
      lastDailyResetDate: '2026-11-18',
      coreCompleted: { q1: true },
      customCompleted: {},
      history: [
        {
          date: '2026-11-17',
          coreCompleted: { q1: true, q2: true },
          customCompleted: {},
          xpGained: 200,
          pointsGained: 200,
          workoutCompleted: false,
          dungeonCleared: false,
          allMainDone: false,
          disciplineScore: 50,
        },
        {
          date: '2026-11-18',
          coreCompleted: { q1: true },
          customCompleted: {},
          xpGained: 100,
          pointsGained: 100,
          workoutCompleted: false,
          dungeonCleared: false,
          allMainDone: false,
          disciplineScore: 25,
        },
      ],
    });
    assert.equal(noDoubleCount, 3);
  });
});

describe('sanitizeCssHexColor, sanitizeMediaUrl, formatStreakDays, clampSetsCount', () => {
  it('accepts valid 3/6 digit hex colors and rejects CSS expressions', () => {
    assert.equal(sanitizeCssHexColor('#0f172a', '#000'), '#0f172a');
    assert.equal(sanitizeCssHexColor('#abc', '#000'), '#abc');
    assert.equal(sanitizeCssHexColor('red; background:url(x)', '#1e1b4b'), '#1e1b4b');
    assert.equal(sanitizeCssHexColor(null, '#fbbf24'), '#fbbf24');
  });

  it('accepts only https, blob, or verified raster/video base64 data URLs without CSS breakout chars', () => {
    assert.equal(
      sanitizeMediaUrl('https://cdn.example.com/bg.webp', 'image'),
      'https://cdn.example.com/bg.webp',
    );
    assert.equal(
      sanitizeMediaUrl('data:image/png;base64,iVBORw0KGgo=', 'image'),
      'data:image/png;base64,iVBORw0KGgo=',
    );
    assert.equal(sanitizeMediaUrl('javascript:alert(1)', 'image'), null);
    assert.equal(sanitizeMediaUrl('data:image/svg+xml;base64,PHN2Zz4=', 'image'), null);
    assert.equal(sanitizeMediaUrl('https://cdn.example.com/a.jpg") onerror="x', 'image'), null);
    assert.equal(sanitizeMediaUrl('http://insecure.example.com/a.jpg', 'image'), null);
  });

  it('accepts only STRYVEN-owned private background object paths and matching media types', () => {
    const userId = '550e8400-e29b-41d4-a716-446655440000';
    assert.equal(
      sanitizeMediaOrStoragePath(`${userId}/image-1798329633997.webp`, 'image'),
      `${userId}/image-1798329633997.webp`,
    );
    assert.equal(
      sanitizeMediaOrStoragePath(`${userId}/video-1798329633997.mp4`, 'video'),
      `${userId}/video-1798329633997.mp4`,
    );
    assert.equal(sanitizeMediaOrStoragePath(`${userId}/video-1798329633997.mp4`, 'image'), null);
    assert.equal(sanitizeMediaOrStoragePath('../image-1.png', 'image'), null);
    assert.equal(sanitizeMediaOrStoragePath('/user/image-1.png', 'image'), null);
    assert.equal(sanitizeMediaOrStoragePath('not-a-uuid/image-1.png', 'image'), null);
    assert.equal(sanitizeMediaOrStoragePath(`${userId}/image-1.svg`, 'image'), null);
  });

  it('formats singular and plural streak days properly', () => {
    assert.equal(formatStreakDays(0), '0 days');
    assert.equal(formatStreakDays(1), '1 day');
    assert.equal(formatStreakDays(14), '14 days');
    assert.equal(formatStreakDays(-3), '0 days');
  });

  it('clamps exercise sets between 1 and 50', () => {
    assert.equal(clampSetsCount('5'), 5);
    assert.equal(clampSetsCount('0'), 1);
    assert.equal(clampSetsCount('999'), 50);
    assert.equal(clampSetsCount('', 3), 3);
  });
});

describe('quest caps and computeElapsedSeconds', () => {
  it('keeps the 10,000 XP daily ceiling while retaining workout safety limits', () => {
    assert.equal(calculateDailyXpAward(9950, 100, false, 10000).awardedXp, 50);
    assert.equal(MAX_CUSTOM_TASKS, 15); // Legacy Extra Quest state compatibility only.
    assert.equal(MAX_WORKOUT_SESSION_SECONDS, 14400);
  });

  it('computes elapsed workout time monotonically across suspended tabs and paused states', () => {
    const startMs = 1_700_000_000_000;
    // Running timer recovers suspended tab gap accurately from startedAt
    assert.equal(computeElapsedSeconds(startMs, 10, true, startMs + 425_900), 425);
    // Paused timer ignores wall-clock passage and keeps fallbackElapsed
    assert.equal(computeElapsedSeconds(startMs, 95, false, startMs + 900_000), 95);
    // Monotonic floor prevents clock skew backwards below fallbackElapsed
    assert.equal(computeElapsedSeconds(startMs + 50_000, 120, true, startMs + 60_000), 120);
    // Handles null startedAt and invalid numbers gracefully
    assert.equal(computeElapsedSeconds(null, -12, true, startMs), 0);
  });
});

describe('custom XP cap, canonical core task lock, challenge parity, and weekly window', () => {
  it('enforces 100 XP ceiling for custom and non-canonical main quests', () => {
    assert.equal(MAX_CUSTOM_TASK_XP, 100);
    assert.equal(capCustomTaskXp(-5), 0);
    assert.equal(capCustomTaskXp(45.8), 45);
    assert.equal(capCustomTaskXp(200), 100);
    assert.equal(capCustomTaskXp(Number.NaN), 0);
  });

  it('locks canonical core task points regardless of inflated client requests', () => {
    assert.equal(isCanonicalCoreTask('sleep'), true);
    assert.equal(isCanonicalCoreTask('train'), true);
    assert.equal(isCanonicalCoreTask('custom_main_1'), false);
    assert.equal(resolveCanonicalMainTaskPoints('sleep', 999), 60);
    assert.equal(resolveCanonicalMainTaskPoints('train', 1), 100);
    assert.equal(resolveCanonicalMainTaskPoints('custom_main_1', 250), 100);
    assert.equal(resolveCanonicalMainTaskPoints('custom_main_1', 75), 75);
  });

  it('keeps DAILY_CHALLENGES coin rewards aligned at 25 coins', () => {
    for (const ch of DAILY_CHALLENGES) {
      assert.equal(ch.coins, 25);
    }
  });

  it('includes exactly the 7-day calendar window (today - 6 .. today) in recentHistory', () => {
    const mkDay = (date: string) => ({
      date,
      coreCompleted: { sleep: true },
      customCompleted: {},
      xpGained: 100,
      pointsGained: 100,
      workoutCompleted: false,
      dungeonCleared: false,
      allMainDone: false,
      disciplineScore: 50,
    });
    const days = recentHistory({
      lastDailyResetDate: '2026-11-19',
      history: [
        mkDay('2026-11-12'), // today - 7 (excluded)
        mkDay('2026-11-13'), // today - 6 (included)
        mkDay('2026-11-16'), // inside window
        mkDay('2026-11-19'), // today (included)
        mkDay('2026-11-20'), // future (excluded)
      ],
    });
    assert.deepEqual(
      days.map((d) => d.date),
      ['2026-11-13', '2026-11-16', '2026-11-19'],
    );
  });
});

describe('isMissingRpcError and isMissingSchemaError', () => {
  it('identifies PostgREST PGRST202 / 42883 missing RPC errors and ignores real server rejections', () => {
    assert.equal(
      isMissingRpcError({
        code: 'PGRST202',
        message: 'Could not find the function public.dispatch_stryven_action(p_action, p_payload, p_today_key) in the schema cache',
      }),
      true,
    );
    assert.equal(
      isMissingRpcError(
        {
          message: 'Could not find the function public.sync_my_leaderboard_entry(p_today_key) in the schema cache',
        },
        'sync_my_leaderboard_entry',
      ),
      true,
    );
    assert.equal(isMissingRpcError({ code: '42883', message: 'function does not exist' }), true);
    assert.equal(isMissingRpcError({ code: 'P0001', message: 'Daily XP cap exceeded' }), false);
    assert.equal(isMissingRpcError({ code: '23505', message: 'duplicate key value' }), false);
    assert.equal(isMissingRpcError(null), false);
  });

  it('identifies PostgREST PGRST205 / 42P01 missing relation errors and ignores permission denials', () => {
    assert.equal(isMissingSchemaError({ code: 'PGRST205', message: 'Could not find table public.study_goals in the schema cache' }), true);
    assert.equal(isMissingSchemaError({ code: '42P01', message: 'relation "public.study_sessions" does not exist' }), true);
    assert.equal(isMissingSchemaError({ code: '42501', message: 'new row violates row-level security policy' }), false);
  });
});

describe('readScopedCustomBgColor cross-account isolation', () => {
  it('migrates legacy custom bg color once to first user without leaking to another account', () => {
    const map = new Map<string, string>([['stryven-custom-bg-color', '#1e1b4b']]);
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };

    assert.equal(readScopedCustomBgColor(storage, 'user-1'), '#1e1b4b');
    assert.equal(map.get(customBgColorStorageKey('user-1')), '#1e1b4b');
    assert.equal(readScopedCustomBgColor(storage, 'user-2'), '');

    map.set(customBgColorStorageKey('user-2'), '#0c4a6e');
    assert.equal(readScopedCustomBgColor(storage, 'user-2'), '#0c4a6e');
    assert.equal(readScopedCustomBgColor(storage, 'user-1'), '#1e1b4b');
  });
});

