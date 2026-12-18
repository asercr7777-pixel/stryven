import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getCoreTaskDispatchFeedback,
  getStudySessionDispatchFeedback,
  getWorkoutSessionDispatchFeedback,
  isTransientProgressionError,
} from './progressionDispatch.ts';
import { createDefaultState } from '../store/defaults.ts';

describe('progressionDispatch status separation and honest user feedback', () => {
  it('identifies transient network and server-outage errors without misclassifying deterministic rejections', () => {
    assert.equal(isTransientProgressionError(new TypeError('Failed to fetch')), true);
    assert.equal(isTransientProgressionError({ status: 503, message: 'Service temporarily unavailable' }), true);
    assert.equal(isTransientProgressionError({ code: 'PGRST002', message: 'schema cache reload' }), true);
    assert.equal(isTransientProgressionError({ code: 'P0001', message: 'Daily XP cap reached' }), false);
    assert.equal(isTransientProgressionError({ code: '23505', message: 'duplicate key value' }), false);
  });

  it('distinguishes confirmed vs local vs queued vs rejected for Main Quests (suppressing confetti when queued)', () => {
    const confirmed = getCoreTaskDispatchFeedback(
      { status: 'confirmed', queued: false },
      { label: 'Train', awardedXp: 100, clearedDailyBoard: false },
    );
    assert.ok(confirmed);
    assert.equal(confirmed.showConfetti, true);
    assert.equal(confirmed.type, 'reward');
    assert.match(confirmed.message, /confirmed.*\+100 XP secured/i);

    const localSingle = getCoreTaskDispatchFeedback(
      { status: 'local', queued: false },
      { label: 'Train', awardedXp: 100, clearedDailyBoard: false },
    );
    assert.ok(localSingle);
    assert.equal(localSingle.showConfetti, true);
    assert.match(localSingle.message, /recorded locally/i);

    const localBoardClear = getCoreTaskDispatchFeedback(
      { status: 'local', queued: false },
      { label: 'Train', awardedXp: 100, clearedDailyBoard: true },
    );
    assert.ok(localBoardClear);
    assert.equal(localBoardClear.showConfetti, true);
    assert.match(localBoardClear.message, /Every active Main Quest is complete/i);

    const queued = getCoreTaskDispatchFeedback(
      { status: 'queued', queued: true, reason: 'Offline' },
      { label: 'Train', awardedXp: 100, clearedDailyBoard: true },
    );
    assert.ok(queued);
    assert.equal(queued.showConfetti, false);
    assert.equal(queued.type, 'info');
    assert.match(queued.message, /saved locally — waiting for cloud synchronization/i);

    assert.equal(
      getCoreTaskDispatchFeedback(
        { status: 'rejected', queued: false, reason: 'Invalid quest' },
        { label: 'Train', awardedXp: 100, clearedDailyBoard: false },
      ),
      null,
    );
    assert.equal(
      getCoreTaskDispatchFeedback(
        { status: 'failed', queued: false, reason: 'Storage full' },
        { label: 'Train', awardedXp: 100, clearedDailyBoard: false },
      ),
      null,
    );
  });

  it('distinguishes confirmed vs local vs queued vs rejected for Study sessions', () => {
    const confirmed = getStudySessionDispatchFeedback(
      { status: 'confirmed', queued: false },
      { durationLabel: '25m', xpAwarded: 150 },
    );
    assert.ok(confirmed);
    assert.equal(confirmed.showConfetti, true);
    assert.equal(confirmed.type, 'reward');
    assert.match(confirmed.message, /\+150 XP awarded/i);

    const queued = getStudySessionDispatchFeedback(
      { status: 'queued', queued: true },
      { durationLabel: '25m', xpAwarded: 150 },
    );
    assert.ok(queued);
    assert.equal(queued.showConfetti, false);
    assert.equal(queued.type, 'info');
    assert.match(queued.message, /waiting for cloud synchronization/i);

    assert.equal(
      getStudySessionDispatchFeedback(
        { status: 'rejected', queued: false },
        { durationLabel: '25m', xpAwarded: 150 },
      ),
      null,
    );
  });

  it('distinguishes confirmed vs local vs queued vs rejected for Training sessions', () => {
    const confirmed = getWorkoutSessionDispatchFeedback(
      { status: 'confirmed', queued: false },
      { dayName: 'Day 1 — Push', durationLabel: '42m' },
    );
    assert.ok(confirmed);
    assert.equal(confirmed.type, 'success');
    assert.match(confirmed.message, /confirmed/i);

    const queued = getWorkoutSessionDispatchFeedback(
      { status: 'queued', queued: true },
      { dayName: 'Day 1 — Push', durationLabel: '42m' },
    );
    assert.ok(queued);
    assert.equal(queued.type, 'info');
    assert.match(queued.message, /waiting for cloud synchronization/i);

    assert.equal(
      getWorkoutSessionDispatchFeedback(
        { status: 'rejected', queued: false },
        { dayName: 'Day 1 — Push', durationLabel: '42m' },
      ),
      null,
    );
  });
});

describe('Default Dark Hunter profile palette consistency across app and SQL migration', () => {
  it('uses unified blue/obsidian/purple defaults on new profiles without gold or orange defaults', () => {
    const def = createDefaultState();
    assert.equal(def.avatarColor, '#3975E8');
    assert.equal(def.bannerColor, '#0D1222');
    assert.equal(def.nameColor, '#8C5CFF');
    assert.equal(def.theme, 'void');

    const migrationSql = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/20261216000000_unify_profile_accent_default_purple.sql'),
      'utf8',
    );
    assert.match(migrationSql, /ALTER COLUMN avatar_color SET DEFAULT '#3975E8'/);
    assert.match(migrationSql, /ALTER COLUMN banner_color SET DEFAULT '#0D1222'/);
    assert.match(migrationSql, /ALTER COLUMN name_color SET DEFAULT '#8C5CFF'/);
    assert.match(migrationSql, /'avatarColor', '#3975E8', 'bannerColor', '#0D1222'/);
    assert.match(migrationSql, /'nameColor', '#8C5CFF', 'theme', 'void'/);
    assert.doesNotMatch(migrationSql, /UPDATE\s+public\.profiles\b/i);
    assert.doesNotMatch(migrationSql, /UPDATE\s+public\.user_state\b/i);
  });
});

describe('Codename async confirmation and PWA service worker offline fallback', () => {
  it('awaits cloud confirmation in Profile and Settings before firing codename success toasts', () => {
    const storeSrc = fs.readFileSync(path.join(process.cwd(), 'src/store/useStore.ts'), 'utf8');
    const settingsSrc = fs.readFileSync(path.join(process.cwd(), 'src/views/Settings.tsx'), 'utf8');
    const profileSrc = fs.readFileSync(path.join(process.cwd(), 'src/views/Profile.tsx'), 'utf8');
    const panelSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/settings/PersonalizationPanel.tsx'), 'utf8');

    assert.match(storeSrc, /async function updateProfile\(/);
    assert.match(storeSrc, /consumePrefQueueKeys\(uidAtCall,\s*\['username'\]\)/);
    assert.match(settingsSrc, /const ok = await updateProfile\(\{ username: normalized \}\)/);
    assert.match(profileSrc, /const ok = await updateProfile\(\{ username: clean \}\)/);
    assert.doesNotMatch(panelSrc, /onBlur=\{/);
  });

  it('guarantees sw.js staleWhileRevalidate falls back to Response.error() when offline and uncached', () => {
    const swSrc = fs.readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');
    assert.match(swSrc, /return cached \|\| \(await fetchPromise\) \|\| Response\.error\(\);/);
  });
});

