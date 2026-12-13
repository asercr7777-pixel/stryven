import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CORE_TASKS, DAILY_CHALLENGES, WEEKLY_MISSIONS } from '../data/tasks';
import { BOSS_CHALLENGES } from '../data/challenges';
import { MILESTONES } from '../data/milestones';
import { RANKS } from '../data/ranks';
import { ALL_CHAPTERS } from '../data/story';

const ROOT_DIR = process.cwd();
const m0 = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/20261114000000_leaderboard_weekly_and_streak_integrity.sql'), 'utf8');
const m1 = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/20261114010000_leaderboard_and_state_integrity_hardening.sql'), 'utf8');
const m2 = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/20261114020000_server_authoritative_user_state_anticheat.sql'), 'utf8');
const m3 = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/20261119000000_handle_new_user_username_conflict_and_guards.sql'), 'utf8');
const m4 = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/20261119010000_security_blocker_remediation.sql'), 'utf8');
const m5 = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/20261212134239_restore_server_authoritative_security.sql'), 'utf8');
const m6 = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/20261213193928_unlimited_main_quests_preserve_daily_xp_cap.sql'), 'utf8');
const m7 = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/20261213213204_retire_story_and_challenge_dispatch_actions.sql'), 'utf8');
const retiredNotificationsSource = fs.readFileSync(path.join(ROOT_DIR, 'supabase/functions/send-scheduled-notifications/index.ts'), 'utf8');
const workoutHookSource = fs.readFileSync(path.join(ROOT_DIR, 'src/hooks/useWorkoutSplit.ts'), 'utf8');
const trainingViewSource = fs.readFileSync(path.join(ROOT_DIR, 'src/views/Training.tsx'), 'utf8');
const storeSource = fs.readFileSync(path.join(ROOT_DIR, 'src/store/useStore.ts'), 'utf8');
const authSource = fs.readFileSync(path.join(ROOT_DIR, 'src/lib/auth.tsx'), 'utf8');
const missionsSource = fs.readFileSync(path.join(ROOT_DIR, 'src/views/Missions.tsx'), 'utf8');
const settingsSource = fs.readFileSync(path.join(ROOT_DIR, 'src/views/Settings.tsx'), 'utf8');

test('Latest migration removes Main Quest count and 600 Base XP budgets while preserving the 10,000 XP cap', () => {
  assert.match(m6, /dispatch_stryven_action\(text,jsonb,text\)/);
  assert.match(m6, /Daily non-canonical main quest XP budget reached/);
  assert.match(m6, /Main quest limit exceeded \(20 max\)/);
  assert.match(m6, /Main Quests are unlimited/);
  assert.match(m6, /10,000 XP cap/);
  assert.match(m6, /No count limit for Main Quests/);
  assert.match(missionsSource, /Unlimited custom Main Quests/);
  assert.doesNotMatch(missionsSource, /MAX_MAIN_TASKS|mainSlotsFull|Main quest limit reached/);
  assert.doesNotMatch(storeSource, /MAX_MAIN_TASKS|Daily custom Main Quest limit reached|13 custom-created Main Quests/);
});

test('SQL migrations revoke direct client mutations on user_state, leaderboard, workout_sessions, and progression_events', () => {
  // public.leaderboard
  assert.match(m0, /REVOKE INSERT,\s*UPDATE ON TABLE public\.leaderboard FROM authenticated;/i);
  assert.match(m0, /GRANT SELECT,\s*DELETE ON TABLE public\.leaderboard TO authenticated;/i);

  // public.user_state
  assert.match(m2, /REVOKE INSERT,\s*UPDATE,\s*DELETE ON TABLE public\.user_state FROM authenticated;/i);
  assert.match(m2, /GRANT SELECT ON TABLE public\.user_state TO authenticated;/i);
  assert.doesNotMatch(m2, /GRANT[^\n]*(INSERT|UPDATE|DELETE)[^\n]*ON TABLE public\.user_state TO authenticated/i);

  // public.workout_sessions — zero direct client mutations (including DELETE)
  assert.match(m2, /REVOKE INSERT,\s*UPDATE,\s*DELETE ON TABLE public\.workout_sessions FROM authenticated;/i);
  assert.match(m2, /GRANT SELECT ON TABLE public\.workout_sessions TO authenticated;/i);
  assert.match(m2, /DROP POLICY IF EXISTS "delete_own_workouts" ON public\.workout_sessions;/i);
  assert.match(m4, /REVOKE INSERT,\s*UPDATE,\s*DELETE ON TABLE public\.workout_sessions FROM authenticated;/i);

  // public.progression_events
  assert.match(m2, /REVOKE INSERT,\s*UPDATE,\s*DELETE ON TABLE public\.progression_events FROM authenticated;/i);
  assert.match(m2, /GRANT SELECT ON TABLE public\.progression_events TO authenticated;/i);
});

test('Frontend store contains zero direct writes to user_state, leaderboard, or workout_sessions', () => {
  assert.doesNotMatch(storeSource, /\.from\('user_state'\)\s*\.\s*(upsert|insert|update|delete)\(/);
  assert.doesNotMatch(storeSource, /\.from\('leaderboard'\)\s*\.\s*(upsert|insert|update)\(/);
  assert.doesNotMatch(storeSource, /\.from\('workout_sessions'\)\s*\.\s*(upsert|insert|update|delete)\(/);

  assert.match(storeSource, /supabase\.rpc\('save_user_preferences'/);
  assert.match(storeSource, /supabase\.rpc\('dispatch_stryven_action'/);
  assert.match(storeSource, /supabase\.rpc\('sync_my_leaderboard_entry'/);
  assert.match(storeSource, /supabase\.rpc\('hide_my_leaderboard_entry'/);
});

test('Server progression RPCs enforce row locks, replay protection, calendar bounds, and daily limits', () => {
  assert.match(m2, /CREATE OR REPLACE FUNCTION public\.dispatch_stryven_action\(/i);
  assert.match(m2, /FROM public\.user_state\s+WHERE user_id = v_uid\s+FOR UPDATE;/i);
  assert.match(m2, /CONSTRAINT progression_events_user_action_key_uniq UNIQUE \(user_id, action_type, idempotency_key\)/i);
  assert.match(m2, /ON CONFLICT \(user_id, action_type, idempotency_key\) DO NOTHING;/i);
  assert.match(m2, /v_parsed BETWEEN \(CURRENT_DATE - 1\) AND \(CURRENT_DATE \+ 1\)/i);
  assert.match(m2, /v_today < v_prev_reset_date/i);
  assert.match(m2, /now\(\) - interval '24 hours'/i);
  assert.match(m2, /ADD COLUMN IF NOT EXISTS started_at timestamptz/i);
  assert.match(m2, /Story chapter not yet unlocked/i);
  assert.match(m2, /Daily custom quest limit reached \(15\/day\)/i);
  assert.match(m2, /Daily workout session limit reached \(5\/day\)/i);
  assert.match(m2, /Daily logged training duration limit exceeded \(4h\/day\)/i);
});

test('Canonical reward catalogs in TypeScript match server-authoritative SQL definitions 1:1', () => {
  // Core tasks defaults + server-locked points table
  for (const task of CORE_TASKS) {
    assert.ok(m2.includes(`'${task.id}'`), `Missing core task ${task.id}`);
    assert.match(m2, new RegExp(`WHEN '${task.id}' THEN ${task.points}::bigint`), `Missing canonical core points for ${task.id}`);
  }

  // Daily challenges
  for (const ch of DAILY_CHALLENGES) {
    assert.ok(m2.includes(`'${ch.id}'`), `Missing daily challenge ${ch.id}`);
    assert.ok(m2.includes(`v_ch_xp := ${ch.xp}`), `Missing daily challenge XP ${ch.xp} for ${ch.id}`);
    assert.equal(ch.coins, 25, `Daily challenge ${ch.id} coins must match SQL (25)`);
  }

  // Weekly missions
  for (const wm of WEEKLY_MISSIONS) {
    assert.ok(m2.includes(`'${wm.id}'`), `Missing weekly mission ${wm.id}`);
    assert.ok(m2.includes(`v_wk_target := ${wm.target}`), `Missing target ${wm.target} for ${wm.id}`);
    assert.ok(m2.includes(`v_wk_xp := ${wm.xp}`), `Missing XP ${wm.xp} for ${wm.id}`);
  }

  // Boss challenges
  for (const bc of BOSS_CHALLENGES) {
    assert.ok(m2.includes(`'${bc.id}'`), `Missing boss challenge ${bc.id}`);
    assert.ok(m2.includes(`v_boss_xp := ${bc.xpReward}`), `Missing boss XP ${bc.xpReward} for ${bc.id}`);
  }

  // Milestones
  for (const ms of MILESTONES) {
    assert.ok(m2.includes(`'${ms.id}'`), `Missing milestone ${ms.id}`);
    assert.ok(m2.includes(`v_ms_xp := ${ms.reward.xp}`), `Missing milestone XP ${ms.reward.xp} for ${ms.id}`);
  }

  // Ranks
  for (const r of RANKS) {
    assert.ok(m2.includes(`WHEN '${r.id}' THEN v_rank_req := ${r.xpRequired}`), `Missing rank ${r.id} reward check`);
    assert.ok(m1.includes(`'${r.id}'`), `Missing rank ${r.id} in leaderboard integrity trigger`);
  }

  // Story workout missions (chapters 1..30)
  const workoutStoryCount = ALL_CHAPTERS.flatMap((c) => c.missions.filter((m) => m.type === 'workout')).length;
  assert.equal(workoutStoryCount, 30);
  assert.match(m2, /v_story_xp := LEAST\(200::bigint, 175::bigint \+ \(v_chapter_num \* 18\)::bigint\);/);
});

test('save_user_preferences strictly allowlists non-progression keys, bounds payloads/IDs, and validates equipped item ownership', () => {
  const prefFnMatch = m2.match(/CREATE OR REPLACE FUNCTION public\.save_user_preferences[\s\S]+?CREATE OR REPLACE FUNCTION public\.dispatch_stryven_action/i);
  assert.ok(prefFnMatch, 'save_user_preferences function must exist');
  const prefFn = prefFnMatch[0];

  // Ensure protected progression keys are NEVER mutated inside save_user_preferences loop
  for (const forbidden of [
    "v_key = 'xp'",
    "v_key = 'dailyXp'",
    "v_key = 'totalPoints'",
    "v_key = 'coins'",
    "v_key = 'streak'",
    "v_key = 'bestStreak'",
    "v_key = 'history'",
    "v_key = 'coreCompleted'",
    "v_key = 'customCompleted'",
    "v_key = 'inventory'",
  ]) {
    assert.ok(!prefFn.includes(forbidden), `Forbidden key mutable in save_user_preferences: ${forbidden}`);
  }

  // Equipped validation checks inventory
  assert.match(prefFn, /FROM jsonb_array_elements\(v_inv\) AS inv\s+WHERE inv->>'id' = v_item_id AND inv->>'type' = v_slot/i);
  // Username update does NOT write nonexistent profiles.updated_at and checks duplicate collision (23505)
  assert.doesNotMatch(prefFn, /updated_at\s*=\s*EXCLUDED\.updated_at/i);
  assert.match(prefFn, /USING ERRCODE = '23505'/);
  // Size and ID overlap guards
  assert.match(prefFn, /octet_length\(p_patch::text\) > 1048576/);
  assert.match(prefFn, /Quest IDs cannot overlap across mainTasks and customTasks/);
  assert.match(prefFn, /Custom quest ID cannot reuse canonical core quest ID/);
  assert.match(prefFn, /LEAST\(100,\s*GREATEST\(0,/);
});

test('All SECURITY DEFINER / SQL helper functions pin SET search_path = \'\' and revoke unauthorized execution', () => {
  for (const [name, sql] of [['m1', m1], ['m2', m2], ['m3', m3], ['m4', m4]] as const) {
    const fnHeaders = sql.match(/CREATE OR REPLACE FUNCTION\s+[\s\S]+?\bAS\s+\$\$/gi) ?? [];
    assert.ok(fnHeaders.length > 0, `Expected functions in ${name}`);
    for (const hdr of fnHeaders) {
      assert.match(hdr, /SET search_path\s*=\s*''/i, `Missing SET search_path = '' in ${name}: ${hdr.slice(0, 90)}`);
    }
  }

  // Internal helpers and triggers cannot be called directly by authenticated/anon/PUBLIC
  for (const fnSig of [
    'stryven_level_from_xp(bigint)',
    'stryven_iso_week_key(date)',
    'stryven_try_parse_date(text)',
    'stryven_try_parse_bigint(text, bigint)',
    'stryven_try_parse_int(text, int)',
    'stryven_build_default_state(date, text)',
    'stryven_canonical_core_task_points(text)',
    'stryven_resolve_today(text)',
    'stryven_count_total_quests(jsonb, text)',
    'stryven_perform_daily_rollover(jsonb, date)',
    'stryven_apply_reward_and_streak(jsonb, date, bigint, bigint, bigint, boolean, boolean)',
    'enforce_user_state_progression()',
    'enforce_leaderboard_integrity()',
  ]) {
    assert.ok(
      m1.includes(`REVOKE ALL ON FUNCTION public.${fnSig} FROM PUBLIC, anon, authenticated;`)
      || m2.includes(`REVOKE ALL ON FUNCTION public.${fnSig} FROM PUBLIC, anon, authenticated;`),
      `Missing REVOKE ALL on ${fnSig}`,
    );
  }

  assert.match(m3, /REVOKE ALL ON FUNCTION public\.handle_new_user\(\) FROM PUBLIC, anon, authenticated;/);
  assert.match(m3, /pg_catalog\.btrim\(pg_catalog\.regexp_replace/);
  assert.match(m3, /WHEN unique_violation THEN/);
  assert.match(m4, /save_shadow_army_state\(jsonb, jsonb, integer\) FROM PUBLIC, anon, authenticated/);
});


test('Latest recovery migration restores the progression guard and blocks direct user/workout writes', () => {
  assert.match(m5, /CREATE OR REPLACE FUNCTION public\.enforce_user_state_progression\(/i);
  assert.match(m5, /CREATE TRIGGER trg_enforce_user_state_progression/i);
  assert.match(m5, /REVOKE INSERT, UPDATE, DELETE ON TABLE public\.user_state FROM authenticated/i);
  assert.match(m5, /REVOKE INSERT, UPDATE, DELETE ON TABLE public\.workout_sessions FROM authenticated/i);
  assert.match(m5, /CREATE POLICY select_own_state/i);
  assert.match(m5, /CREATE POLICY select_own_workouts/i);
});

test('Retired Story and Challenge progression actions are blocked at the public RPC boundary', () => {
  assert.match(m7, /ALTER FUNCTION public\.dispatch_stryven_action\(text, jsonb, text\)\s+RENAME TO dispatch_stryven_action_internal/i);
  assert.match(m7, /REVOKE ALL ON FUNCTION public\.dispatch_stryven_action_internal\(text, jsonb, text\)\s+FROM PUBLIC, anon, authenticated/i);
  for (const action of [
    'claim_boss_challenge',
    'claim_daily_challenge',
    'claim_weekly_mission',
    'complete_story_mission',
  ]) {
    assert.ok(m7.includes(`'${action}'`), `Retired progression action remains callable: ${action}`);
  }
  assert.match(m7, /RAISE EXCEPTION 'This progression action has been retired'/);
  assert.match(m7, /RETURN public\.dispatch_stryven_action_internal\(p_action, p_payload, p_today_key\)/);
  assert.match(m7, /GRANT EXECUTE ON FUNCTION public\.dispatch_stryven_action\(text, jsonb, text\)\s+TO authenticated/i);
});

test('Retired reminder endpoint is JWT-gated and cannot call OneSignal or service-role APIs', () => {
  assert.match(retiredNotificationsSource, /FEATURE_RETIRED/);
  assert.match(retiredNotificationsSource, /status: 410/);
  assert.doesNotMatch(retiredNotificationsSource, /SUPABASE_SERVICE_ROLE_KEY|ONESIGNAL_REST_API_KEY|onesignal\\.com/i);
  assert.doesNotMatch(workoutHookSource, /ALL_CHAPTERS|completeStoryMission|stryven-story-event|STORY_WORKOUT_KEY/);
  assert.doesNotMatch(trainingViewSource, /ALL_CHAPTERS|completeStoryMission|stryven-story-event|STORY_WORKOUT_KEY/);
  assert.match(workoutHookSource, /shouldPreferCloudWorkoutPlan/);
  assert.doesNotMatch(workoutHookSource, /\.from\(['"]workout_sessions['"]\)\s*\.\s*(upsert|insert|update|delete)\(/);
});

test('Anti-cheat closeout: leaderboard media scrub, cross-epoch daily budgets, unified rollover, and non-streak claim semantics', () => {
  // Signed bucket URL & uploaded background scrub
  assert.match(m1, /\/storage\/v1\/object\/sign\/backgrounds\//);
  assert.match(m1, /IF v_bg_type = 'animated' AND v_bg_id IS NOT NULL/);
  assert.match(m4, /WHERE avatar ~\* '\/storage\/v1\/object\/sign\/backgrounds\/'/);
  assert.match(m4, /WHERE background_type IS DISTINCT FROM 'animated'/);

  // Cross-epoch quest limits, disabled core quest check, anti-burst, and claim streak exclusion
  assert.match(m2, /IF NOT v_task_enabled THEN\s+RAISE EXCEPTION 'Core quest is disabled/i);
  assert.match(m2, /\(v_noncanon_count >= 13 OR \(v_noncanon_base_xp \+ v_task_points\) > 600\)/);
  assert.match(m2, /\(v_custom_today_base_xp \+ v_task_points\) > 600/);
  assert.match(m2, /FROM public\.progression_events AS pe/);
  assert.match(m2, /FROM auth\.users AS u WHERE u\.id = v_uid/);
  assert.match(m2, /v_state := public\.stryven_perform_daily_rollover\(v_state, v_today\);/);
  assert.match(m2, /v_cutoff_date := v_today - 6;/);
  assert.match(m2, /v_epoch := v_epoch \+ 1;/);

  // Story missions, daily challenges, weekly missions, bosses, milestones must NOT increment streak (p_mark_streak = false)
  assert.match(m2, /stryven_apply_reward_and_streak\(v_state, v_today, v_story_xp, 0, 0, true, false\)/);
  assert.match(m2, /stryven_apply_reward_and_streak\(v_state, v_today, v_ch_xp, 0, 25, true, false\)/);
  assert.match(m2, /stryven_apply_reward_and_streak\(v_state, v_today, v_wk_xp, 0, v_wk_coins, true, false\)/);
  assert.match(m2, /stryven_apply_reward_and_streak\(v_state, v_today, v_boss_xp, v_boss_xp, 0, true, false\)/);
  assert.match(m2, /stryven_apply_reward_and_streak\(v_state, v_today, v_ms_xp, 0, 0, true, false\)/);
});

test('Frontend auth, missions, settings, and store enforce server-parity and fail closed in cloud mode', () => {
  // No blind post-signup profiles.update in auth.tsx; reads canonical profiles.username
  assert.doesNotMatch(authSource, /\.from\('profiles'\)\s*\.\s*update\(/);
  assert.match(authSource, /\.from\('profiles'\)\s*\.\s*select\('username'\)/);

  // Missions enforces canonical core XP lock and custom 100 XP ceiling
  assert.match(missionsSource, /isCanonicalCoreTask/);
  assert.match(missionsSource, /capCustomTaskXp/);
  assert.match(missionsSource, /disabled=\{isLockedCoreXp\}/);

  // Settings uses explicit Save Codename control instead of keystroke RPC thrash
  assert.match(settingsSource, /Save Codename/);
  assert.match(settingsSource, /commitCodename/);

  // Store removes claimChallenge double-coin & non-activity streak bugs, rolls back rejected workouts, and guards dead legacy mutators
  assert.doesNotMatch(storeSource, /challenge\.coins \+ 25/);
  assert.match(storeSource, /rollbackLocalWorkoutEntry/);
  assert.match(storeSource, /function clearDungeon\([^)]*\):[^{]*\{\s*if\s*\(isSupabaseConfigured\(\)\)\s*return/);
});

test('Additive streak shield rollover migration preserves search_path, grants, and advances lastActiveDate on shielded 1-day gap', () => {
  const m5 = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/20261203000000_fix_streak_shield_rollover.sql'), 'utf8');
  assert.match(m5, /CREATE OR REPLACE FUNCTION public\.stryven_perform_daily_rollover\(/i);
  assert.match(m5, /SET search_path\s*=\s*''/i);
  assert.match(m5, /REVOKE ALL ON FUNCTION public\.stryven_perform_daily_rollover\(jsonb, date\) FROM PUBLIC, anon, authenticated;/i);
  assert.match(m5, /IF v_diff = 2 AND v_shield > 0 THEN[\s\S]+?v_last_active_str := to_char\(p_today - 1, 'YYYY-MM-DD'\);/i);
  assert.match(m5, /jsonb_set\(p_state, '\{lastActiveDate\}', to_jsonb\(v_last_active_str\), true\)/i);
});
