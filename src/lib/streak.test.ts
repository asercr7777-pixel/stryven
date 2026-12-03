import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDailyStreakActivity,
  buildStreakCalendar,
  calculateWeeklyXp,
  diffCalendarDays,
  getLocalDateKey,
  getWeekKey,
  getWeekStartKey,
  reconcileDailyResetStreak,
} from './streak';
import type { DayRecord } from '../store/types';

test('diffCalendarDays and getLocalDateKey handle DST and timezones cleanly', () => {
  // US DST spring-forward weekend (23-hour day in America/New_York) still counts as 1 calendar day
  assert.equal(diffCalendarDays('2026-03-07', '2026-03-08'), 1);
  assert.equal(diffCalendarDays('2026-03-08', '2026-03-09'), 1);
  // Leap year Feb 28 -> Feb 29 -> Mar 1
  assert.equal(diffCalendarDays('2024-02-28', '2024-02-29'), 1);
  assert.equal(diffCalendarDays('2024-02-29', '2024-03-01'), 1);
  // Explicit IANA timezone formatting
  const utcInstant = new Date('2026-11-14T02:30:00Z');
  assert.equal(getLocalDateKey(utcInstant, 'UTC'), '2026-11-14');
  assert.equal(getLocalDateKey(utcInstant, 'America/Los_Angeles'), '2026-11-13');
});

test('applyDailyStreakActivity prevents duplicate same-day increments and handles gaps', () => {
  const day1 = applyDailyStreakActivity(
    { streak: 0, bestStreak: 0, lastActiveDate: null, streakShield: 0 },
    '2026-11-10',
  );
  assert.equal(day1.streak, 1);
  assert.equal(day1.bestStreak, 1);
  assert.equal(day1.incremented, true);

  // Duplicate completion same day must NOT increment streak
  const dup = applyDailyStreakActivity(day1, '2026-11-10');
  assert.equal(dup.streak, 1);
  assert.equal(dup.incremented, false);

  // Next consecutive day increments streak
  const day2 = applyDailyStreakActivity(dup, '2026-11-11');
  assert.equal(day2.streak, 2);
  assert.equal(day2.bestStreak, 2);
  assert.equal(day2.incremented, true);

  // Traveling west (local date appears earlier than lastActiveDate) preserves streak safely
  const westShift = applyDailyStreakActivity(day2, '2026-11-10');
  assert.equal(westShift.streak, 2);
  assert.equal(westShift.incremented, false);

  // Missing 1 day with a Streak Shield consumes shield and continues streak
  const shielded = applyDailyStreakActivity(
    { streak: 4, bestStreak: 6, lastActiveDate: '2026-11-11', streakShield: 1 },
    '2026-11-13',
  );
  assert.equal(shielded.streak, 5);
  assert.equal(shielded.streakShield, 0);
  assert.equal(shielded.bestStreak, 6);

  // Multi-day gap without shield resets to 1 on new activity while keeping bestStreak
  const broken = applyDailyStreakActivity(
    { streak: 5, bestStreak: 8, lastActiveDate: '2026-11-10', streakShield: 0 },
    '2026-11-14',
  );
  assert.equal(broken.streak, 1);
  assert.equal(broken.bestStreak, 8);
});

test('reconcileDailyResetStreak preserves yesterday activity and resets missed days', () => {
  assert.deepEqual(
    reconcileDailyResetStreak(
      { streak: 5, bestStreak: 5, lastActiveDate: '2026-11-13', streakShield: 0 },
      '2026-11-14',
    ),
    { streak: 5, bestStreak: 5, lastActiveDate: '2026-11-13', streakShield: 0 },
  );

  assert.deepEqual(
    reconcileDailyResetStreak(
      { streak: 5, bestStreak: 7, lastActiveDate: '2026-11-10', streakShield: 0 },
      '2026-11-14',
    ),
    { streak: 0, bestStreak: 7, lastActiveDate: '2026-11-10', streakShield: 0 },
  );

  // Backward timezone/clock shift preserves streak, shields, and lastActiveDate
  assert.deepEqual(
    reconcileDailyResetStreak(
      { streak: 5, bestStreak: 7, lastActiveDate: '2026-11-14', streakShield: 1 },
      '2026-11-13',
    ),
    { streak: 5, bestStreak: 7, lastActiveDate: '2026-11-14', streakShield: 1 },
  );

  // Zero active streak does not waste a shield on missed days
  assert.deepEqual(
    reconcileDailyResetStreak(
      { streak: 0, bestStreak: 7, lastActiveDate: '2026-11-10', streakShield: 1 },
      '2026-11-13',
    ),
    { streak: 0, bestStreak: 7, lastActiveDate: '2026-11-10', streakShield: 1 },
  );
});

test('Streak Shield rollover advances lastActiveDate to yesterday so later same-day activity preserves streak without extra shield use', () => {
  // Exact reproduction: active Nov 11 (streak 4, 1 shield), missed Nov 12, opens app Nov 13
  const afterRollover = reconcileDailyResetStreak(
    { streak: 4, bestStreak: 6, lastActiveDate: '2026-11-11', streakShield: 1 },
    '2026-11-13',
  );
  assert.deepEqual(afterRollover, {
    streak: 4,
    bestStreak: 6,
    lastActiveDate: '2026-11-12',
    streakShield: 0,
  });

  // First activity later on Nov 13 must advance streak to 5 and NOT reset to 1
  const firstActivity = applyDailyStreakActivity(afterRollover, '2026-11-13');
  assert.deepEqual(firstActivity, {
    streak: 5,
    bestStreak: 6,
    lastActiveDate: '2026-11-13',
    streakShield: 0,
    incremented: true,
  });

  // Repeated activity on Nov 13 stays idempotent
  const secondActivity = applyDailyStreakActivity(firstActivity, '2026-11-13');
  assert.deepEqual(secondActivity, {
    streak: 5,
    bestStreak: 6,
    lastActiveDate: '2026-11-13',
    streakShield: 0,
    incremented: false,
  });

  // Next morning rollover (Nov 14) sees yesterday activity and preserves streak
  assert.deepEqual(reconcileDailyResetStreak(secondActivity, '2026-11-14'), {
    streak: 5,
    bestStreak: 6,
    lastActiveDate: '2026-11-13',
    streakShield: 0,
  });
});

test('Streak Shield rollover consumes only 1 shield when holding multiple shields and handles DST/unprotected gaps', () => {
  // Holding 2 shields across a 1-day gap consumes 1 at rollover and 0 on same-day completion
  const twoShieldRollover = reconcileDailyResetStreak(
    { streak: 8, bestStreak: 8, lastActiveDate: '2026-03-07', streakShield: 2 },
    '2026-03-09', // crosses US DST spring-forward cleanly
  );
  assert.deepEqual(twoShieldRollover, {
    streak: 8,
    bestStreak: 8,
    lastActiveDate: '2026-03-08',
    streakShield: 1,
  });

  const dstActivity = applyDailyStreakActivity(twoShieldRollover, '2026-03-09');
  assert.deepEqual(dstActivity, {
    streak: 9,
    bestStreak: 9,
    lastActiveDate: '2026-03-09',
    streakShield: 1,
    incremented: true,
  });

  // Returning with 1 remaining shield and skipping today uses the 2nd shield tomorrow
  const skippedTodayThenTomorrow = reconcileDailyResetStreak(twoShieldRollover, '2026-03-10');
  assert.deepEqual(skippedTodayThenTomorrow, {
    streak: 8,
    bestStreak: 8,
    lastActiveDate: '2026-03-09',
    streakShield: 0,
  });

  // Missing 2 full days (diff === 3) exceeds single-day shield protection: resets streak without burning shield
  const multiDayGap = reconcileDailyResetStreak(
    { streak: 5, bestStreak: 9, lastActiveDate: '2026-11-10', streakShield: 1 },
    '2026-11-13',
  );
  assert.deepEqual(multiDayGap, {
    streak: 0,
    bestStreak: 9,
    lastActiveDate: '2026-11-10',
    streakShield: 1,
  });
  assert.deepEqual(applyDailyStreakActivity(multiDayGap, '2026-11-13'), {
    streak: 1,
    bestStreak: 9,
    lastActiveDate: '2026-11-13',
    streakShield: 1,
    incremented: true,
  });
});

test('buildStreakCalendar and calculateWeeklyXp compute exact dates and weekly totals', () => {
  const history: DayRecord[] = [
    {
      date: '2026-11-08', // previous week Sunday
      coreCompleted: { sleep: true },
      customCompleted: {},
      xpGained: 500,
      pointsGained: 500,
      workoutCompleted: false,
      dungeonCleared: false,
      allMainDone: false,
      disciplineScore: 20,
    },
    {
      date: '2026-11-12', // current week Thursday
      coreCompleted: { sleep: true, train: true },
      customCompleted: {},
      xpGained: 310,
      pointsGained: 310,
      workoutCompleted: true,
      dungeonCleared: false,
      allMainDone: true,
      disciplineScore: 100,
    },
  ];

  assert.equal(getWeekStartKey('2026-11-14'), '2026-11-09');
  assert.equal(getWeekKey('2026-11-14'), '2026-W46');
  // 310 (Nov 12) + 180 (Nov 14 today) = 490 (excludes Nov 8 from prior week)
  assert.equal(calculateWeeklyXp(history, '2026-11-14', 180), 490);

  const cal = buildStreakCalendar(history, '2026-11-14', '2026-11-14', 7);
  assert.equal(cal.length, 7);
  assert.equal(cal[6].date, '2026-11-14');
  assert.equal(cal[6].isToday, true);
  assert.equal(cal[6].active, true);
  assert.equal(cal[4].date, '2026-11-12');
  assert.equal(cal[4].fullClear, true);
  assert.equal(cal[4].workout, true);
});
