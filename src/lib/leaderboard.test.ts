import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeLeaderboardRows,
  sortLeaderboardEntries,
  paginateLeaderboard,
  findCurrentUserEntry,
  sanitizeAvatar,
} from './leaderboard';

test('normalizeLeaderboardRows sanitizes untrusted input, invalid avatars, negative numbers, and stale week XP', () => {
  const rows = normalizeLeaderboardRows(
    [
      {
        user_id: 'u-1',
        username: '   Shadow Monarch   ',
        avatar: 'javascript:alert(1)',
        xp: 6500,
        weekly_xp: 900,
        week_key: '2026-W45',
        level: 0,
        streak: -4,
        best_streak: 3,
        tasks_completed: 25,
        discipline_score: 120,
        aura_color: 'invalid-color',
      },
      {
        user_id: 'u-2',
        username: 'Aria',
        avatar: 'https://example.com/a.png',
        xp: 1200,
        weekly_xp: 450,
        week_key: '2026-W46',
        level: 4,
        streak: 7,
        best_streak: 10,
      },
    ],
    '2026-W46',
    'u-2',
  );

  assert.equal(rows.length, 2);
  assert.equal(rows[0].avatar, '🐺');
  assert.equal(rows[0].level, 1);
  assert.equal(rows[0].streak, 0);
  assert.equal(rows[0].bestStreak, 3);
  assert.equal(rows[0].weeklyXp, 0); // stale week zeroed out
  assert.equal(rows[0].rankName, 'A-Rank'); // derived canonically from 6500 XP
  assert.equal(rows[0].disciplineScore, 100);
  assert.equal(rows[1].isCurrentUser, true);
  assert.equal(rows[1].weeklyXp, 450);
  assert.equal(rows[1].avatar, 'https://example.com/a.png');
});

test('sanitizeAvatar rejects unsafe schemes and allows emoji or valid https URLs', () => {
  assert.equal(sanitizeAvatar('https://cdn.example.com/avatar.webp'), 'https://cdn.example.com/avatar.webp');
  assert.equal(sanitizeAvatar('http://insecure.example.com/a.png'), '🐺');
  assert.equal(sanitizeAvatar('data:text/html,<script>'), '🐺');
  assert.equal(sanitizeAvatar('🗡️'), '🗡️');
});

test('sortLeaderboardEntries orders global, weekly, and streak leaderboards accurately with dense rank positions', () => {
  const base = normalizeLeaderboardRows(
    [
      { user_id: 'a', username: 'Alpha', xp: 5000, weekly_xp: 200, week_key: '2026-W46', streak: 3, best_streak: 8 },
      { user_id: 'b', username: 'Beta', xp: 1500, weekly_xp: 1200, week_key: '2026-W46', streak: 14, best_streak: 14 },
      { user_id: 'c', username: 'Gamma', xp: 5000, weekly_xp: 600, week_key: '2026-W46', streak: 5, best_streak: 5, level: 9 },
    ],
    '2026-W46',
    'b',
  );

  const globalSorted = sortLeaderboardEntries(base, 'global');
  assert.deepEqual(
    globalSorted.map((e) => [e.id, e.rankPosition]),
    [
      ['c', 1],
      ['a', 2],
      ['b', 3],
    ],
  );
  assert.equal(findCurrentUserEntry(globalSorted)?.rankPosition, 3);

  const weeklySorted = sortLeaderboardEntries(base, 'weekly');
  assert.deepEqual(
    weeklySorted.map((e) => [e.id, e.rankPosition]),
    [
      ['b', 1],
      ['c', 2],
      ['a', 3],
    ],
  );

  const streakSorted = sortLeaderboardEntries(base, 'streak');
  assert.deepEqual(
    streakSorted.map((e) => [e.id, e.rankPosition]),
    [
      ['b', 1],
      ['c', 2],
      ['a', 3],
    ],
  );
});

test('paginateLeaderboard clamps page numbers and slices rows cleanly', () => {
  const sample = Array.from({ length: 23 }, (_, i) => ({
    user_id: `u-${i + 1}`,
    username: `Hunter ${i + 1}`,
    xp: (25 - i) * 100,
    weekly_xp: 100,
    week_key: '2026-W46',
    streak: i,
  }));
  const sorted = sortLeaderboardEntries(normalizeLeaderboardRows(sample, '2026-W46', null), 'global');

  const p1 = paginateLeaderboard(sorted, 1, 10);
  assert.equal(p1.page, 1);
  assert.equal(p1.totalPages, 3);
  assert.equal(p1.items.length, 10);
  assert.equal(p1.items[0].rankPosition, 1);

  const p3 = paginateLeaderboard(sorted, 99, 10);
  assert.equal(p3.page, 3);
  assert.equal(p3.items.length, 3);
  assert.equal(p3.items[2].rankPosition, 23);
});

import fs from 'node:fs';
import path from 'node:path';
import { RANKS, getRankByXp } from '../data/ranks';
import { AURAS } from '../data/collections';
import { levelFromXp } from '../store/defaults';
import { calculateDailyXpAward, DAILY_XP_CAP_DEFAULT } from './progression';
import { applyDailyStreakActivity, calculateWeeklyXp, getWeekKey } from './streak';

const ROOT_DIR = process.cwd();

test('Security Migration 20261114000000 revokes direct INSERT/UPDATE on public.leaderboard and preserves owner DELETE', () => {
  const sql = fs.readFileSync(
    path.join(ROOT_DIR, 'supabase/migrations/20261114000000_leaderboard_weekly_and_streak_integrity.sql'),
    'utf8',
  );
  assert.match(sql, /REVOKE ALL ON TABLE public\.leaderboard FROM PUBLIC,\s*anon;/i);
  assert.match(sql, /REVOKE INSERT,\s*UPDATE ON TABLE public\.leaderboard FROM authenticated;/i);
  assert.match(sql, /GRANT SELECT,\s*DELETE ON TABLE public\.leaderboard TO authenticated;/i);
  assert.doesNotMatch(sql, /GRANT[^\n]*INSERT[^\n]*ON[^\n]*public\.leaderboard TO authenticated/i);
  assert.doesNotMatch(sql, /GRANT[^\n]*UPDATE[^\n]*ON[^\n]*public\.leaderboard TO authenticated/i);
});

test('Security Migration 20261114010000 implements user_state progression guard, canonical rank parity, aura parity, and auth.uid()-bound RPCs', () => {
  const sql = fs.readFileSync(
    path.join(ROOT_DIR, 'supabase/migrations/20261114010000_leaderboard_and_state_integrity_hardening.sql'),
    'utf8',
  );
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.stryven_try_parse_bigint\(/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.enforce_user_state_progression\(\)/i);
  assert.match(sql, /CREATE TRIGGER trg_enforce_user_state_progression/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.sync_my_leaderboard_entry\(p_today_key text DEFAULT NULL\)/i);
  assert.match(sql, /SECURITY DEFINER/i);
  assert.match(sql, /v_uid uuid := auth\.uid\(\)/i);
  assert.match(sql, /GROUP BY 1/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.hide_my_leaderboard_entry\(\)/i);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.sync_my_leaderboard_entry\(text\) TO authenticated;/i);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.hide_my_leaderboard_entry\(\) TO authenticated;/i);

  // Verify every single rank ID & XP threshold in RANKS exists in SQL trigger derivation
  for (const rank of RANKS) {
    assert.ok(sql.includes(`'${rank.id}'`), `Missing rank ID ${rank.id} in SQL`);
    if (rank.xpRequired > 0) {
      assert.ok(sql.includes(`v_xp >= ${rank.xpRequired}`), `Missing threshold ${rank.xpRequired} for ${rank.id}`);
    }
  }

  // Verify every Aura ID & color in AURAS is mapped in sync_my_leaderboard_entry
  for (const aura of AURAS) {
    assert.ok(sql.includes(`WHEN '${aura.id}' THEN '${aura.color}'`), `Missing aura ${aura.id} (${aura.color}) in SQL`);
  }
});

test('Frontend store routes leaderboard sync strictly through server RPCs with zero direct upsert/insert/update calls', () => {
  const storeSource = fs.readFileSync(path.join(ROOT_DIR, 'src/store/useStore.ts'), 'utf8');
  assert.match(storeSource, /supabase\.rpc\('sync_my_leaderboard_entry'/);
  assert.match(storeSource, /supabase\.rpc\('hide_my_leaderboard_entry'\)/);
  assert.doesNotMatch(storeSource, /from\('leaderboard'\)\s*\.\s*(upsert|insert|update)\(/);
});

test('Progression invariants enforce daily XP ceiling, canonical rank & level, weekly XP caps, and +1/day streak bounds', () => {
  // 1. User cannot award arbitrary XP above DAILY_XP_CAP_DEFAULT (10,000) in a single day
  const burstAttempt = calculateDailyXpAward(9500, 50000, true, DAILY_XP_CAP_DEFAULT);
  assert.equal(burstAttempt.awardedXp, 500);
  assert.equal(burstAttempt.newDailyXp, 10000);
  assert.equal(burstAttempt.capped, true);

  // 2. Rank & level always derive monotonically from XP
  assert.equal(getRankByXp(0).id, 'E');
  assert.equal(getRankByXp(75000).id, 'SYSTEM_OVERLORD');
  assert.equal(levelFromXp(0), 1);
  assert.ok(levelFromXp(75000) > levelFromXp(8500));

  // 3. Weekly XP sums strictly within current ISO week and respects single-day ceiling
  const history = [
    { date: '2026-11-16', coreCompleted: {}, customCompleted: {}, xpGained: 10000, pointsGained: 10000, workoutCompleted: true, dungeonCleared: false, allMainDone: true, disciplineScore: 100 },
    { date: '2026-11-17', coreCompleted: {}, customCompleted: {}, xpGained: 4200, pointsGained: 4200, workoutCompleted: false, dungeonCleared: false, allMainDone: false, disciplineScore: 70 },
    { date: '2026-11-02', coreCompleted: {}, customCompleted: {}, xpGained: 9000, pointsGained: 9000, workoutCompleted: false, dungeonCleared: false, allMainDone: false, disciplineScore: 80 },
  ];
  assert.equal(getWeekKey('2026-11-18'), '2026-W47');
  assert.equal(calculateWeeklyXp(history, '2026-11-18', 1500), 15700);

  // 4. Duplicate same-day activity cannot inflate streak; new day increments by at most +1
  const sameDay = applyDailyStreakActivity(
    { streak: 5, bestStreak: 12, lastActiveDate: '2026-11-18', streakShield: 0 },
    '2026-11-18',
  );
  assert.equal(sameDay.streak, 5);
  assert.equal(sameDay.bestStreak, 12);
  assert.equal(sameDay.incremented, false);

  const nextDay = applyDailyStreakActivity(
    { streak: 5, bestStreak: 12, lastActiveDate: '2026-11-18', streakShield: 0 },
    '2026-11-19',
  );
  assert.equal(nextDay.streak, 6);
  assert.equal(nextDay.bestStreak, 12);
  assert.equal(nextDay.incremented, true);
});

