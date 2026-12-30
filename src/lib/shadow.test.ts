import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  SHADOW_IDENTITY,
  buildShadowSystemInstruction,
  composeContextualReaction,
  createDefaultShadowPreferences,
  getShadowGreeting,
} from './shadow/personality.ts';
import {
  clearUserMemories,
  createMemoryItem,
  deleteMemoryById,
  editMemoryItemById,
  isSensitiveMemoryContent,
  retrieveRelevantMemories,
  sanitizeMemoryContent,
  upsertMemoryItem,
} from './shadow/memory.ts';
import {
  computeShadowBackoffMs,
  enqueueShadowSyncOp,
  formatShadowSyncLabel,
  getPendingDestructiveGuards,
  isShadowSyncOpReady,
  isValidUuid,
  mapPrefsToRow,
  mapRowToPrefs,
  markShadowSyncOpFailed,
  mergeMemoriesByKey,
  mergeMessagesById,
  mergePreferencesLww,
  mergeReactionsByIdempotency,
  removeShadowSyncOp,
  sanitizeQuietHoursTimezone,
} from './shadow/sync.ts';
import { exportShadowDataPayload } from './shadow/storage.ts';
import {
  buildAchievementIdempotencyKey,
  buildReactionFromEvent,
  classifyAchievementImportance,
  createShadowAchievementEvent,
  shouldReactToAchievement,
} from './shadow/events.ts';
import {
  buildDailyBriefing,
  buildDevelopmentRoadmap,
  buildEndOfDayReview,
  buildHonestLocalCoachingReply,
  buildWeeklyReview,
  canInitiateProactiveMessage,
  isWithinQuietHours,
  validateProposedAction,
} from './shadow/coaching.ts';
import {
  SHADOW_OFFICIAL_VOICE,
  chunkSpeechText,
  getSpeechLocale,
  selectShadowVoice,
  speakShadowText,
} from './shadow/voice.ts';
import { base64UrlToUint8Array, buildSafeNotificationUrl, isValidVapidPublicKey } from './shadow/push.ts';
import type { ShadowContextSnapshot } from './shadow/types.ts';

const ROOT = process.cwd();

function sampleContext(overrides: Partial<ShadowContextSnapshot> = {}): ShadowContextSnapshot {
  return {
    capturedAt: Date.parse('2026-12-29T12:00:00.000Z'),
    currentView: 'dashboard',
    userId: 'user-test',
    username: 'Tariq',
    xp: 2450,
    level: 5,
    rankName: 'Vanguard',
    rankId: 'vanguard',
    nextRankName: 'Warden',
    xpToNextRank: 550,
    streak: 7,
    bestStreak: 14,
    streakShield: 1,
    dailyXp: 180,
    dailyCap: 600,
    quests: {
      activeCount: 4,
      completedToday: 2,
      pendingTitles: ['Deep Work Block', 'Hydrate 3L'],
      completedTitles: ['Morning Mobility', 'No Sugar'],
    },
    training: {
      todaySplitName: 'Push Day',
      todayExerciseCount: 6,
      totalSessions: 12,
      totalMinutes: 660,
      workoutsCompletedToday: 0,
      lastWorkoutDate: '2026-12-28',
    },
    study: {
      subjectCount: 4,
      todayMinutes: 40,
      dailyGoalMinutes: 90,
      totalSessions: 10,
      overdueTaskCount: 1,
      dueRevisionCount: 2,
      pendingTaskCount: 3,
      topSubjects: ['Algorithms', 'Physics'],
    },
    rules: {
      elementCount: 7,
      activeRuleCount: 5,
      totalCompletions: 28,
      todayCompletions: 2,
      recentRuleTitles: ['Morning Walk', 'No Late Scroll'],
    },
    privacy: {
      showOnLeaderboard: true,
    },
    ...overrides,
  };
}

test('Shadow personality supports independent EN, AR Standard, and AR Egyptian with safety rules', () => {
  assert.equal(SHADOW_IDENTITY.name, 'SHADOW');
  assert.ok(SHADOW_IDENTITY.safetyBoundaries.length >= 5);

  const enInstr = buildShadowSystemInstruction({
    language: 'en',
    arabicDialect: 'egyptian',
    tone: 'calm',
    intensity: 'balanced',
  });
  assert.ok(enInstr.includes('English'));

  const arStdInstr = buildShadowSystemInstruction({
    language: 'ar',
    arabicDialect: 'standard',
    tone: 'strategic',
    intensity: 'focused',
  });
  assert.ok(arStdInstr.includes('الفصحى'));

  const arEgInstr = buildShadowSystemInstruction({
    language: 'ar',
    arabicDialect: 'egyptian',
    tone: 'encouraging',
    intensity: 'light',
  });
  assert.ok(arEgInstr.includes('مصرية'));

  const enGreeting = getShadowGreeting({ language: 'en', arabicDialect: 'egyptian', username: 'Tariq' });
  const arGreeting = getShadowGreeting({ language: 'ar', arabicDialect: 'egyptian', username: 'طارق' });
  assert.ok(enGreeting.includes('Tariq'));
  assert.ok(arGreeting.includes('طارق'));
  assert.notEqual(enGreeting, arGreeting);
});

test('Shadow memory filters sensitive data, isolates users, deduplicates, retrieves relevant items, and deletes cleanly', () => {
  assert.equal(isSensitiveMemoryContent('My password is 123456'), true);
  assert.equal(isSensitiveMemoryContent('Here is my api_key sk_live_abc'), true);
  assert.equal(isSensitiveMemoryContent('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sig'), true);
  assert.equal(isSensitiveMemoryContent('4111 1111 1111 1111'), true);
  assert.equal(sanitizeMemoryContent('password: secret'), null);
  assert.equal(sanitizeMemoryContent('Prefer training at 6am before work'), 'Prefer training at 6am before work');

  const m1 = createMemoryItem({
    userId: 'user-a',
    layer: 'long_term',
    category: 'goal',
    key: 'primary-goal',
    content: 'Finish algorithms exam with high score',
    importance: 5,
    now: 1000,
  });
  const m2 = createMemoryItem({
    userId: 'user-a',
    layer: 'preference',
    category: 'routine',
    key: 'gym-time',
    content: 'Trains strength at 6am on weekdays',
    importance: 3,
    now: 2000,
  });
  const mOther = createMemoryItem({
    userId: 'user-b',
    layer: 'long_term',
    category: 'goal',
    key: 'other-user-goal',
    content: 'Private goal for user B',
    importance: 5,
    now: 3000,
  });
  assert.ok(m1 && m2 && mOther);

  let store = upsertMemoryItem([], m1!);
  store = upsertMemoryItem(store, m2!);
  const updatedM2 = createMemoryItem({
    userId: 'user-a',
    layer: 'preference',
    category: 'routine',
    key: 'gym-time',
    content: 'Updated: trains strength at 7am',
    importance: 4,
    now: 4000,
  });
  store = upsertMemoryItem(store, updatedM2!);
  assert.equal(store.length, 2, 'Upsert must deduplicate by layer + key');
  assert.ok(store.some((m) => m.content.includes('7am')));

  const mixed = [...store, mOther!];
  const retrieved = retrieveRelevantMemories({
    userId: 'user-a',
    memories: mixed,
    query: 'study exam algorithms',
    limit: 1,
  });
  assert.equal(retrieved.length, 1);
  assert.equal(retrieved[0].userId, 'user-a');
  assert.ok(retrieved[0].content.includes('algorithms'));

  const afterDelete = deleteMemoryById('user-a', mixed, m1!.id);
  assert.equal(afterDelete.some((m) => m.id === m1!.id), false);
  assert.equal(afterDelete.some((m) => m.id === mOther!.id), true, 'Deleting user-a memory must never affect user-b');

  const afterClear = clearUserMemories('user-a', mixed);
  assert.equal(afterClear.length, 1);
  assert.equal(afterClear[0].userId, 'user-b');
});

test('Achievement engine classifies importance, blocks queued/duplicate events, and composes bilingual reactions', () => {
  assert.equal(classifyAchievementImportance('rank_up'), 'rank_up');
  assert.equal(classifyAchievementImportance('daily_board_cleared'), 'significant');
  assert.equal(classifyAchievementImportance('streak_milestone'), 'consistency');
  assert.equal(classifyAchievementImportance('rule_milestone'), 'major');
  assert.equal(classifyAchievementImportance('rule_completed'), 'small');
  assert.equal(classifyAchievementImportance('study_session_completed', { durationMinutes: 60 }), 'significant');
  assert.equal(classifyAchievementImportance('study_session_completed', { durationMinutes: 25 }), 'regular');

  const key = buildAchievementIdempotencyKey({
    userId: 'u1',
    eventType: 'rule_completed',
    recordId: 'r1',
    dateBucket: '2026-12-29',
  });
  assert.equal(key, 'u1:rule_completed:r1:2026-12-29');

  const prefs = createDefaultShadowPreferences();
  const queuedEvent = createShadowAchievementEvent({
    userId: 'u1',
    eventType: 'quest_completed',
    sourceModule: 'quests',
    recordId: 'q1',
    title: 'Deep Work',
    deliveryStatus: 'queued',
  });
  assert.ok(queuedEvent);
  assert.equal(shouldReactToAchievement(queuedEvent!, prefs, new Set()), false, 'Queued unconfirmed events must not celebrate');

  const confirmedEvent = createShadowAchievementEvent({
    userId: 'u1',
    eventType: 'rule_completed',
    sourceModule: 'rules',
    recordId: 'r1',
    title: 'Never miss morning walk',
    deliveryStatus: 'confirmed',
  });
  assert.ok(confirmedEvent);
  assert.equal(shouldReactToAchievement(confirmedEvent!, prefs, new Set()), true);
  assert.equal(
    shouldReactToAchievement(confirmedEvent!, prefs, new Set([confirmedEvent!.idempotencyKey])),
    false,
    'Duplicate idempotency key must be suppressed',
  );

  const rxnEn = buildReactionFromEvent(confirmedEvent!, prefs);
  assert.ok(rxnEn.text.includes('Never miss morning walk'));

  const prefsAr = { ...prefs, language: 'ar' as const, arabicDialect: 'egyptian' as const };
  const rxnAr = composeContextualReaction(confirmedEvent!, prefsAr);
  assert.ok(rxnAr.includes('Never miss morning walk'));
  assert.notEqual(rxnEn.text, rxnAr);
});

test('Quiet hours (overnight wrap), proactive caps, briefings, roadmap, and local coaching work from real context', () => {
  const quiet = { enabled: true, start: '22:30', end: '07:00', timezone: 'UTC' };
  assert.equal(isWithinQuietHours(quiet, new Date('2026-12-29T23:15:00Z')), true);
  assert.equal(isWithinQuietHours(quiet, new Date('2026-12-29T06:45:00Z')), true);
  assert.equal(isWithinQuietHours(quiet, new Date('2026-12-29T12:00:00Z')), false);

  const prefs = createDefaultShadowPreferences();
  prefs.notifications.quietHours = quiet;
  assert.equal(
    canInitiateProactiveMessage({
      prefs,
      sentTodayCount: 0,
      lastSentAt: null,
      now: Date.parse('2026-12-29T23:30:00Z'),
    }).allowed,
    false,
  );
  assert.equal(
    canInitiateProactiveMessage({
      prefs,
      sentTodayCount: prefs.notifications.maxPerDay,
      lastSentAt: null,
      now: Date.parse('2026-12-29T12:00:00Z'),
    }).reason,
    'daily_frequency_limit',
  );
  assert.equal(
    canInitiateProactiveMessage({
      prefs,
      sentTodayCount: 1,
      lastSentAt: Date.parse('2026-12-29T11:45:00Z'),
      now: Date.parse('2026-12-29T12:00:00Z'),
    }).reason,
    'cooldown_active',
  );
  assert.equal(
    canInitiateProactiveMessage({
      prefs,
      sentTodayCount: 1,
      lastSentAt: Date.parse('2026-12-29T10:00:00Z'),
      now: Date.parse('2026-12-29T12:00:00Z'),
    }).allowed,
    true,
  );

  const ctx = sampleContext();
  const dailyEn = buildDailyBriefing(ctx, 'en');
  assert.ok(dailyEn.headline.includes('Tariq'));
  assert.ok(dailyEn.priorities.some((p) => p.includes('Push Day')));

  const dailyAr = buildDailyBriefing(ctx, 'ar');
  assert.ok(dailyAr.headline.includes('ملخص'));

  const eod = buildEndOfDayReview(ctx, 'en');
  assert.equal(eod.kind, 'end_of_day');

  const weekly = buildWeeklyReview(ctx, 'en');
  assert.equal(weekly.kind, 'weekly_review');

  const roadmap = buildDevelopmentRoadmap(ctx, 'en');
  assert.ok(roadmap.length >= 2);

  const localReply = buildHonestLocalCoachingReply({
    query: 'What should I focus on next?',
    ctx,
    memories: [],
    language: 'en',
    arabicDialect: 'egyptian',
  });
  assert.ok(localReply.text.length > 20);
});

test('Controlled action validator blocks forbidden XP/rank/SQL mutations and invalid routes', () => {
  assert.equal(
    validateProposedAction({
      id: '1',
      type: 'modify_xp' as never,
      label: 'Hack XP',
      description: 'Should fail',
      requiresApproval: true,
      status: 'pending',
      payload: {},
    }).valid,
    false,
  );
  assert.equal(
    validateProposedAction({
      id: '2',
      type: 'grant_xp' as never,
      label: 'Grant XP',
      description: 'Should fail',
      requiresApproval: true,
      status: 'pending',
      payload: {},
    }).valid,
    false,
  );
  assert.equal(
    validateProposedAction({
      id: '3',
      type: 'navigate',
      label: 'Evil route',
      description: 'Should fail',
      targetView: 'admin-sql' as never,
      requiresApproval: true,
      status: 'pending',
      payload: {},
    }).valid,
    false,
  );
  assert.equal(
    validateProposedAction({
      id: '4',
      type: 'navigate',
      label: 'Open Rules',
      description: 'Safe navigation',
      targetView: 'rules',
      requiresApproval: true,
      status: 'pending',
      payload: {},
    }).valid,
    true,
  );
  assert.equal(
    validateProposedAction({
      id: '5',
      type: 'save_goal_memory',
      label: 'Save Goal',
      description: 'Safe memory save',
      requiresApproval: true,
      status: 'pending',
      payload: { content: 'Read 20 pages daily' },
    }).valid,
    true,
  );
});

test('Voice helpers chunk long text, map locales, and pick matching language voices safely', () => {
  assert.equal(getSpeechLocale('ar'), 'ar-EG');
  assert.equal(getSpeechLocale('en'), 'en-US');

  const long = 'First sentence here. '.repeat(20);
  const chunks = chunkSpeechText(long, 120);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((c) => c.length <= 120));

  const mockVoices = [
    { name: 'English Basic', lang: 'en-US' },
    { name: 'Microsoft Tarik Online (Natural)', lang: 'ar-EG' },
  ] as SpeechSynthesisVoice[];
  assert.equal(selectShadowVoice(mockVoices, 'ar', null)?.name, 'Microsoft Tarik Online (Natural)');
  assert.equal(selectShadowVoice(mockVoices, 'en', null)?.lang, 'en-US');
});

test('Push helpers prevent open redirects and decode base64url VAPID keys cleanly', () => {
  assert.equal(buildSafeNotificationUrl('rules'), '/?view=rules');
  assert.equal(buildSafeNotificationUrl('https://evil.example/phish'), '/?view=dashboard');
  assert.equal(buildSafeNotificationUrl('../../secret'), '/?view=dashboard');
  assert.equal(buildSafeNotificationUrl(undefined), '/?view=dashboard');

  const decoded = base64UrlToUint8Array('AQID');
  assert.deepEqual(Array.from(decoded), [1, 2, 3]);
});

test('Shadow migration is strictly additive, enforces owner-only RLS, revokes anon grants, and avoids legacy collisions', () => {
  const migPath = path.join(ROOT, 'supabase', 'migrations', '20261229000000_create_shadow_companion.sql');
  const sql = fs.readFileSync(migPath, 'utf8');

  // No executable DROP/TRUNCATE statements outside SQL comments
  const uncommented = sql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');

  assert.equal(/\bTRUNCATE\b/i.test(uncommented), false);
  assert.equal(/\bDROP\s+TABLE\b/i.test(uncommented), false);
  assert.equal(/shadow_army_state/i.test(uncommented), false, 'Must not collide with or touch legacy shadow_army_state');
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS public.shadow_preferences'));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS public.shadow_conversations'));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS public.shadow_messages'));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS public.shadow_memories'));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS public.shadow_achievement_events'));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS public.shadow_reactions'));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS public.shadow_push_subscriptions'));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS public.shadow_action_audit'));
  assert.ok(sql.includes('UNIQUE (user_id, idempotency_key)'));
  assert.ok(sql.includes('ENABLE ROW LEVEL SECURITY'));
  assert.ok(sql.includes('REVOKE ALL ON'));
  assert.ok(sql.includes('FROM PUBLIC, anon'));
  assert.ok(sql.includes('(SELECT auth.uid()) = user_id'));
});

test('Service worker preserves fail-closed install while adding safe push and notificationclick deep links', () => {
  const swPath = path.join(ROOT, 'public', 'sw.js');
  const sw = fs.readFileSync(swPath, 'utf8');

  assert.ok(sw.includes("const CACHE_VERSION = 'v4.6.0-shadow'"));
  assert.ok(sw.includes("self.addEventListener('push'"));
  assert.ok(sw.includes("self.addEventListener('notificationclick'"));
  assert.ok(sw.includes('resolveSafeNotificationUrl'));
  assert.ok(sw.includes('parsed.origin !== self.location.origin'));
  assert.ok(sw.includes('!shellVerified || !manifest.ok'));
});

test('Shadow client source contains zero @google/genai imports, zero API keys, and zero external image portraits', () => {
  const dirs = [path.join(ROOT, 'src', 'lib', 'shadow'), path.join(ROOT, 'src', 'components', 'shadow')];
  for (const dir of dirs) {
    const files = fs.readdirSync(dir);
    for (const file of files) {
      const content = fs.readFileSync(path.join(dir, file), 'utf8');
      assert.equal(content.includes('@google/genai'), false, `${file} must not bundle @google/genai in client`);
      assert.equal(/AIza[0-9A-Za-z_-]{20,}/.test(content), false, `${file} must not contain hardcoded API keys`);
      assert.equal(/VAPID_PRIVATE_KEY/.test(content), false, `${file} must never reference VAPID_PRIVATE_KEY in client code`);
      assert.equal(/xi-api-key/i.test(content), false, `${file} must never send xi-api-key from client code`);
      assert.equal(/ELEVENLABS_API_KEY['"]?\s*[:=]\s*['"][^'"]+['"]/i.test(content), false, `${file} must never hardcode ELEVENLABS_API_KEY`);
      assert.equal(/\bsk_[0-9a-zA-Z]{20,}\b/.test(content), false, `${file} must never contain an ElevenLabs secret key`);
      assert.equal(/<img\b/i.test(content), false, `${file} must remain abstract SVG/CSS without human image portraits`);
    }
  }
});

test('VAPID public key validator accepts genuine 65-byte P-256 keys and rejects invalid/fake keys', () => {
  const { publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = publicKey.export({ format: 'jwk' });
  const uncompressed = Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(jwk.x!, 'base64url'),
    Buffer.from(jwk.y!, 'base64url'),
  ]).toString('base64url');

  assert.equal(isValidVapidPublicKey(uncompressed), true);
  assert.equal(isValidVapidPublicKey('fake-vapid-key'), false);
  assert.equal(isValidVapidPublicKey('A'.repeat(87)), false, 'Must start with uncompressed prefix 0x04');
  assert.equal(isValidVapidPublicKey(''), false);
  assert.equal(isValidVapidPublicKey(null), false);

  const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert.equal(/^VAPID_PRIVATE_KEY=\S+/m.test(envExample), false, '.env.example must never hold a real VAPID private key');

  const pushFn = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'shadow-push', 'index.ts'), 'utf8');
  assert.ok(pushFn.includes('npm:web-push@3.6.7'), 'shadow-push must use web-push for RFC 8291/8292 delivery');
  assert.ok(pushFn.includes('webpush.setVapidDetails'));
  assert.ok(pushFn.includes('statusCode === 404 || statusCode === 410'), 'shadow-push must clean up expired subscriptions');
  assert.ok(pushFn.includes('PUSH_UNCONFIGURED'), 'shadow-push must fail honestly if VAPID secrets are missing');
});

test('Additive hardening migration aligns CHECK constraints, adds timezone & memory_key, and enforces parent-owner RLS', () => {
  const migPath = path.join(ROOT, 'supabase', 'migrations', '20261230000000_harden_shadow_timezone_and_rls.sql');
  assert.ok(fs.existsSync(migPath), 'Hardening migration must exist');
  const sql = fs.readFileSync(migPath, 'utf8');
  const uncommented = sql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');

  assert.equal(/\bTRUNCATE\b/i.test(uncommented), false);
  assert.equal(/\bDROP\s+TABLE\b/i.test(uncommented), false);
  assert.equal(/\bDELETE\s+FROM\b/i.test(uncommented), false);
  assert.equal(/shadow_army_state/i.test(uncommented), false);
  assert.ok(sql.includes('ADD COLUMN IF NOT EXISTS timezone'));
  assert.ok(sql.includes('ADD COLUMN IF NOT EXISTS memory_key'));
  assert.ok(sql.includes('idx_shadow_messages_conv_owner_fk'));
  assert.ok(sql.includes('idx_shadow_reactions_event_owner_fk'));
  assert.ok(sql.includes("'strategic'") && sql.includes("'local_coach'") && sql.includes("'save_goal_memory'"));
  assert.ok(sql.includes('FROM public.shadow_conversations AS c'));
  assert.ok(sql.includes('FROM public.shadow_achievement_events AS e'));
  assert.ok(sql.includes('REVOKE ALL ON'));
  assert.ok(sql.includes('FROM PUBLIC, anon'));
});

test('Quiet hours evaluate accurately across timezones, overnight wraps, equal start/end, midnight, and DST', () => {
  // Equal start/end means empty quiet window
  assert.equal(isWithinQuietHours({ enabled: true, start: '22:00', end: '22:00', timezone: 'UTC' }, new Date('2026-12-29T22:00:00Z')), false);

  // Midnight boundary
  assert.equal(isWithinQuietHours({ enabled: true, start: '23:00', end: '06:00', timezone: 'UTC' }, new Date('2026-12-30T00:00:00Z')), true);
  assert.equal(isWithinQuietHours({ enabled: true, start: '23:00', end: '06:00', timezone: 'UTC' }, new Date('2026-12-30T06:00:00Z')), false);

  // Africa/Cairo (UTC+2 in winter): 21:00 UTC == 23:00 Cairo -> inside 22:30-07:00
  assert.equal(isWithinQuietHours({ enabled: true, start: '22:30', end: '07:00', timezone: 'Africa/Cairo' }, new Date('2026-12-29T21:00:00Z')), true);
  assert.equal(isWithinQuietHours({ enabled: true, start: '22:30', end: '07:00', timezone: 'Africa/Cairo' }, new Date('2026-12-29T18:00:00Z')), false);

  // America/New_York DST check: July (EDT, UTC-4): 02:30 UTC == 22:30 EDT -> inside 22:30-07:00
  assert.equal(isWithinQuietHours({ enabled: true, start: '22:30', end: '07:00', timezone: 'America/New_York' }, new Date('2026-07-15T02:30:00Z')), true);
  // November after fall-back (EST, UTC-5): 02:30 UTC == 21:30 EST -> outside 22:30-07:00
  assert.equal(isWithinQuietHours({ enabled: true, start: '22:30', end: '07:00', timezone: 'America/New_York' }, new Date('2026-11-15T02:30:00Z')), false);

  assert.equal(sanitizeQuietHoursTimezone('Africa/Cairo'), 'Africa/Cairo');
  assert.equal(sanitizeQuietHoursTimezone('Invalid/Not_A_Zone'), 'UTC');
  assert.equal(sanitizeQuietHoursTimezone(''), 'UTC');
});

test('Shadow sync helpers handle UUID validation, LWW/dedupe merges, backoff queue, prefs round-trip, and memory edit secret blocking', () => {
  const m = createMemoryItem({
    userId: 'u1',
    layer: 'long_term',
    category: 'goal',
    key: 'reading',
    content: 'Read 20 pages daily',
    now: 1000,
  });
  assert.ok(m);
  assert.equal(isValidUuid(m!.id), true, 'New memories must use UUID v4 IDs');

  const blocked = editMemoryItemById('u1', [m!], m!.id, 'My password is supersecret', 2000);
  assert.equal(blocked.updated, null, 'Editing memory must block sensitive content');
  assert.equal(blocked.next[0].content, 'Read 20 pages daily');

  const edited = editMemoryItemById('u1', [m!], m!.id, 'Read 30 pages before sleep', 2000);
  assert.ok(edited.updated);
  assert.equal(edited.next[0].content, 'Read 30 pages before sleep');

  const base = createDefaultShadowPreferences();
  base.notifications.quietHours.timezone = 'Africa/Cairo';
  base.tone = 'strategic';
  base.intensity = 'focused';
  base.voice.mode = 'text-and-voice';
  base.updatedAt = 5000;
  const row = mapPrefsToRow('u1', base);
  assert.equal(row.timezone, 'Africa/Cairo');
  const roundTrip = mapRowToPrefs({ ...row, updated_at: new Date(6000).toISOString() }, createDefaultShadowPreferences());
  assert.equal(roundTrip.notifications.quietHours.timezone, 'Africa/Cairo');
  assert.equal(roundTrip.tone, 'strategic');
  assert.equal(roundTrip.intensity, 'focused');
  assert.equal(roundTrip.voice.mode, 'text-and-voice');

  const older = { ...base, updatedAt: 1000, tone: 'calm' as const };
  assert.equal(mergePreferencesLww(older, roundTrip).tone, 'strategic');
  assert.equal(mergePreferencesLww({ ...roundTrip, updatedAt: 9000, tone: 'direct' }, roundTrip).tone, 'direct');

  const mergedMem = mergeMemoriesByKey('u1', [edited.next[0]], [{ ...m!, updatedAt: 500 }]);
  assert.equal(mergedMem.length, 1);
  assert.equal(mergedMem[0].content, 'Read 30 pages before sleep');

  const msgA = { id: 'm1', conversationId: 'c1', userId: 'u1', role: 'user' as const, text: 'hi', language: 'en' as const, createdAt: 100, source: 'user' as const };
  const msgB = { ...msgA, id: 'm2', createdAt: 200, text: 'hello' };
  const mergedMsg = mergeMessagesById('u1', [msgA], [msgA, msgB]);
  assert.equal(mergedMsg.length, 2);

  const rxn1 = { id: 'r1', eventId: 'e1', idempotencyKey: 'k1', userId: 'u1', eventType: 'rule_completed' as const, sourceModule: 'rules' as const, importance: 'small' as const, language: 'en' as const, text: 'Done', createdAt: 100, spoken: false, dismissed: false };
  assert.equal(mergeReactionsByIdempotency('u1', [rxn1], [rxn1]).length, 1);

  let q = enqueueShadowSyncOp([], { userId: 'u1', kind: 'upsert_prefs', dedupeKey: 'prefs', payload: {} }, 1000);
  q = enqueueShadowSyncOp(q, { userId: 'u1', kind: 'upsert_prefs', dedupeKey: 'prefs', payload: { v: 2 } }, 1100);
  assert.equal(q.length, 1, 'Same dedupeKey must replace prior queued op');
  assert.equal(isShadowSyncOpReady(q[0], 1100), true);
  q = markShadowSyncOpFailed(q, q[0].id, 'network down', 2000);
  assert.equal(q[0].attempts, 1);
  assert.equal(isShadowSyncOpReady(q[0], 2100), false);
  assert.ok(computeShadowBackoffMs(5) >= computeShadowBackoffMs(1));
  q = removeShadowSyncOp(q, q[0].id);
  assert.equal(q.length, 0);
});

test('Edge Functions enforce SSRF/rate limits, timezone quiet hours, enum allowlists, and timeouts', () => {
  const pushFn = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'shadow-push', 'index.ts'), 'utf8');
  assert.ok(pushFn.includes('isSafePushEndpoint'), 'shadow-push must block SSRF endpoints');
  assert.ok(pushFn.includes('Intl.DateTimeFormat'), 'shadow-push must evaluate quiet hours using IANA timezone');
  assert.ok(pushFn.includes('list_devices'), 'shadow-push must expose metadata-only list_devices');
  assert.ok(pushFn.includes('sanitizeCategories'), 'shadow-push must sanitize categories allowlist');

  const aiFn = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'shadow-ai', 'index.ts'), 'utf8');
  assert.ok(aiFn.includes('AbortController'), 'shadow-ai must enforce upstream timeout');
  assert.ok(aiFn.includes('gemini-2.5-flash'), 'shadow-ai should default to gemini-2.5-flash');
  assert.equal(aiFn.includes('aistudio-build'), false, 'shadow-ai must not send aistudio-build User-Agent');
});

test('Official Omar voice spec, consent default, sync round-trip, no silent browser fallback, and shadow-tts security', () => {
  assert.equal(SHADOW_OFFICIAL_VOICE.name, 'Omar');
  assert.equal(SHADOW_OFFICIAL_VOICE.provider, 'elevenlabs');
  assert.equal(SHADOW_OFFICIAL_VOICE.voiceId, 'erFJevGCT0rMZPhBbaep');
  assert.equal(SHADOW_OFFICIAL_VOICE.modelId, 'eleven_multilingual_v2');
  assert.equal(
    SHADOW_OFFICIAL_VOICE.testPhrase,
    'أهلًا، أنا Shadow. أنا هنا علشان أساعدك تراجع تقدمك، ترتب أولوياتك، وتاخد خطوتك الجاية بثبات.',
  );

  // Default external TTS consent must be explicitly false
  const defaults = createDefaultShadowPreferences();
  assert.equal(defaults.voice.provider, 'elevenlabs');
  assert.equal(defaults.voice.preferredVoiceName, 'Omar');
  assert.equal(defaults.voice.externalTtsConsent, false);
  assert.equal(defaults.voice.speechRate, 0.98);

  // Round-trip consent and clamped speed through sync mapper
  const prefs = createDefaultShadowPreferences();
  prefs.voice.externalTtsConsent = true;
  prefs.voice.speechRate = 1.5; // should clamp to 1.2
  const row = mapPrefsToRow('u1', prefs);
  assert.equal(row.voice_rate, 1.2);
  const restored = mapRowToPrefs({ ...row, updated_at: new Date(7000).toISOString() }, createDefaultShadowPreferences());
  assert.equal(restored.voice.externalTtsConsent, true);
  assert.equal(restored.voice.provider, 'elevenlabs');
  assert.equal(restored.voice.speechRate, 1.2);

  // Legacy row missing externalTtsConsent must restore safely to false
  const legacyRow = { ...row, reactions: {} };
  const legacyRestored = mapRowToPrefs(legacyRow, createDefaultShadowPreferences());
  assert.equal(legacyRestored.voice.externalTtsConsent, false);

  // speakShadowText must NEVER silently fall back to browser SpeechSynthesis
  let reportedError: string | null = null;
  const ok = speakShadowText({
    text: 'أهلًا، أنا Shadow.',
    language: 'ar',
    voicePrefs: prefs.voice,
    onError: (msg) => {
      reportedError = msg;
    },
  });
  assert.equal(ok, false);
  assert.ok(reportedError && /Omar|ElevenLabs/i.test(reportedError), 'Must report honest error instead of browser fallback');

  // Verify shadow-tts Edge Function security posture
  const ttsFn = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'shadow-tts', 'index.ts'), 'utf8');
  assert.ok(ttsFn.includes('authenticateUser'), 'shadow-tts must authenticate requests via JWT');
  assert.ok(ttsFn.includes('CONSENT_REQUIRED'), 'shadow-tts must enforce explicit user consent');
  assert.ok(ttsFn.includes('MAX_TEXT_CHARS = 800'), 'shadow-tts must bound request text length');
  assert.ok(ttsFn.includes('checkRateLimit'), 'shadow-tts must enforce per-user rate limiting');
  assert.ok(ttsFn.includes('AbortController'), 'shadow-tts must enforce upstream timeout');
  assert.ok(ttsFn.includes('TTS_UNCONFIGURED'), 'shadow-tts must report unconfigured status honestly');
  assert.ok(ttsFn.includes('VOICE_ACCESS_DENIED'), 'shadow-tts must map 401/403 Voice Library permission failures');
  assert.ok(ttsFn.includes("'xi-api-key': apiKey"), 'shadow-tts must forward ElevenLabs key strictly server-side');
  assert.ok(ttsFn.includes('eleven_multilingual_v2'), 'shadow-tts must use eleven_multilingual_v2');
  assert.equal(/console\.(log|info|warn|error)\(/.test(ttsFn), false, 'shadow-tts must never log user conversation text or secrets');

  const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert.equal(/^ELEVENLABS_API_KEY=\S+/m.test(envExample), false, '.env.example must never hold a real ElevenLabs API key');
});

test('Sync labels, anti-resurrection queue guards, non-schema error honesty, export isolation, and 4-tab palette integrity', () => {
  assert.equal(formatShadowSyncLabel('synced'), 'Synced');
  assert.equal(formatShadowSyncLabel('syncing'), 'Syncing');
  assert.equal(formatShadowSyncLabel('offline'), 'Offline — Changes Saved Locally');
  assert.equal(formatShadowSyncLabel('error'), 'Sync Failed');
  assert.equal(formatShadowSyncLabel('auth_required'), 'Authentication Required');
  assert.equal(formatShadowSyncLabel('schema_missing'), 'Schema Missing');
  assert.equal(formatShadowSyncLabel('not_configured'), 'Not Configured');

  // Offline clear_memories must purge pending upsert_memory & delete_memory ops for same user
  const memA = createMemoryItem({
    userId: 'u1',
    layer: 'long_term',
    category: 'goal',
    key: 'goal-a',
    content: 'Train 4x weekly',
    now: 1000,
  })!;
  const memB = createMemoryItem({
    userId: 'u1',
    layer: 'long_term',
    category: 'routine',
    key: 'routine-b',
    content: 'Read before sleep',
    now: 1100,
  })!;

  let q = enqueueShadowSyncOp([], { userId: 'u1', kind: 'upsert_memory', dedupeKey: 'm1', payload: { memory: memA } }, 1000);
  q = enqueueShadowSyncOp(q, { userId: 'u1', kind: 'upsert_memory', dedupeKey: 'm2', payload: { memory: memB } }, 1100);
  // Deleting memA removes its queued upsert and sets delete guard
  q = enqueueShadowSyncOp(q, { userId: 'u1', kind: 'delete_memory', dedupeKey: `del-mem:${memA.id}`, payload: { memoryId: memA.id } }, 1200);
  assert.equal(q.some((op) => op.kind === 'upsert_memory' && (op.payload.memory as { id: string }).id === memA.id), false);
  const delGuards = getPendingDestructiveGuards(q, 'u1');
  assert.equal(delGuards.deletedMemoryIds.has(memA.id), true);
  assert.equal(delGuards.hasClearMemories, false);

  // Clearing all memories removes queued upserts & deletes and sets clear guard
  q = enqueueShadowSyncOp(q, { userId: 'u1', kind: 'clear_memories', dedupeKey: 'clear-mem:u1', payload: {} }, 1300);
  assert.equal(q.length, 1);
  assert.equal(q[0].kind, 'clear_memories');
  assert.equal(getPendingDestructiveGuards(q, 'u1').hasClearMemories, true);

  // Clearing messages purges queued upsert_message ops
  let mq = enqueueShadowSyncOp([], { userId: 'u1', kind: 'upsert_message', dedupeKey: 'msg:1', payload: {} }, 1000);
  mq = enqueueShadowSyncOp(mq, { userId: 'u1', kind: 'clear_messages', dedupeKey: 'clear-msg:u1', payload: {} }, 1100);
  assert.equal(mq.length, 1);
  assert.equal(getPendingDestructiveGuards(mq, 'u1').hasClearMessages, true);

  // Export payload must include schemaVersion/exportTimestamp and isolate strictly to active userId
  const exported = exportShadowDataPayload({
    userId: 'u1',
    prefs: createDefaultShadowPreferences(),
    memories: [memA, { ...memB, userId: 'u2' }],
    reactions: [],
    messages: [],
  });
  assert.equal(exported.schemaVersion, '1.1');
  assert.ok(exported.exportTimestamp);
  assert.equal(exported.memories.length, 1);
  assert.equal(exported.memories[0].userId, 'u1');

  // cloudClient must fail honestly on non-schema errors and expose authRequired
  const cloudSrc = fs.readFileSync(path.join(ROOT, 'src', 'lib', 'shadow', 'cloudClient.ts'), 'utf8');
  assert.ok(cloudSrc.includes('authRequired: true'));
  assert.ok(cloudSrc.includes('if (anyError) {'));

  // shadow-ai must map upstream auth/model/rate errors cleanly
  const aiSrc = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'shadow-ai', 'index.ts'), 'utf8');
  assert.ok(aiSrc.includes('PROVIDER_AUTH_FAILED'));
  assert.ok(aiSrc.includes('MODEL_NOT_FOUND'));
  assert.ok(aiSrc.includes('PROVIDER_RATE_LIMITED'));

  // ShadowPanel must keep all 4 tabs, alertdialog confirmations, and zero warm amber/yellow/emerald accents
  const panelSrc = fs.readFileSync(path.join(ROOT, 'src', 'components', 'shadow', 'ShadowPanel.tsx'), 'utf8');
  assert.ok(panelSrc.includes("id: 'chat'") && panelSrc.includes("id: 'briefing'") && panelSrc.includes("id: 'timeline'") && panelSrc.includes("id: 'memory'"));
  assert.ok(panelSrc.includes('role="alertdialog"'));
  assert.ok(panelSrc.includes("setConfirmAction('clear_chat')"));
  assert.ok(panelSrc.includes("setConfirmAction('clear_memories')"));
  assert.equal(/\b(amber|yellow|orange|emerald)-\d{2,3}\b/.test(panelSrc), false, 'ShadowPanel must not use warm amber/yellow/orange/emerald accents');
});
