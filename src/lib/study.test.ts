import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateStudySessionXp,
  computeStudyAnalytics,
  computeStudyElapsedSeconds,
  createIdleStudyTimerSnapshot,
  DAILY_STUDY_XP_CAP,
  hasCompletedStudyLocalId,
  MAX_STUDY_SESSION_SECONDS,
  MAX_STUDY_XP_PER_SESSION,
  normalizeStudyGoals,
  normalizeStudySubjectInput,
  parseStudyTimerSnapshot,
  pauseStudyTimerSnapshot,
  serializeStudyTimerSnapshot,
  startStudyTimerSnapshot,
  type StudySession,
  type StudySubject,
} from './study.ts';

test('Study timer accurately survives pause, resume, refresh serialization, and tab suspension', () => {
  const startMs = 1_700_000_000_000;
  const idle = createIdleStudyTimerSnapshot('subj-math');
  const running = startStudyTimerSnapshot(idle, 'subj-math', 'sess-1', startMs);
  assert.equal(running.status, 'running');
  assert.equal(computeStudyElapsedSeconds(running, startMs + 185_000), 185);

  // Pause after 185s
  const paused = pauseStudyTimerSnapshot(running, startMs + 185_000);
  assert.equal(paused.status, 'paused');
  assert.equal(paused.accumulatedSeconds, 185);
  assert.equal(computeStudyElapsedSeconds(paused, startMs + 900_000), 185);

  // Serialize & restore across page reload, then resume 10 minutes later
  const serialized = serializeStudyTimerSnapshot(paused);
  assert.ok(serialized);
  const restored = parseStudyTimerSnapshot(serialized);
  assert.equal(restored.sessionId, 'sess-1');
  assert.equal(restored.accumulatedSeconds, 185);

  const resumed = startStudyTimerSnapshot(restored, 'subj-math', 'ignored', startMs + 600_000);
  assert.equal(resumed.sessionId, 'sess-1');
  assert.equal(computeStudyElapsedSeconds(resumed, startMs + 720_000), 305);

  // Max session clamp (8 hours)
  assert.equal(computeStudyElapsedSeconds(resumed, startMs + 50_000_000), MAX_STUDY_SESSION_SECONDS);
});

test('Study XP is deterministic, guards tiny spam sessions, and obeys daily & per-session caps', () => {
  // Under 5 minutes logs time/history only, awards 0 XP
  const tiny = calculateStudySessionXp({
    durationSeconds: 180,
    todayStudyXp: 0,
    todayTotalXp: 0,
  });
  assert.equal(tiny.qualifiesForXp, false);
  assert.equal(tiny.xpAwarded, 0);

  // 25 minutes = 75 XP
  const focus = calculateStudySessionXp({
    durationSeconds: 1500,
    todayStudyXp: 0,
    todayTotalXp: 0,
  });
  assert.equal(focus.qualifiesForXp, true);
  assert.equal(focus.xpAwarded, 75);

  // 90 minutes clamps at MAX_STUDY_XP_PER_SESSION (180 XP)
  const deep = calculateStudySessionXp({
    durationSeconds: 5400,
    todayStudyXp: 0,
    todayTotalXp: 0,
  });
  assert.equal(deep.xpAwarded, MAX_STUDY_XP_PER_SESSION);

  // Daily Study XP cap (600 XP) prevents exceeding budget
  const nearCap = calculateStudySessionXp({
    durationSeconds: 5400,
    todayStudyXp: DAILY_STUDY_XP_CAP - 40,
    todayTotalXp: 1000,
  });
  assert.equal(nearCap.xpAwarded, 40);
  assert.equal(nearCap.cappedByStudyDailyLimit, true);

  // System daily XP cap (10,000 XP) is respected
  const nearSysCap = calculateStudySessionXp({
    durationSeconds: 3600,
    todayStudyXp: 0,
    todayTotalXp: 9975,
  });
  assert.equal(nearSysCap.xpAwarded, 25);
  assert.equal(nearSysCap.cappedBySystemDailyLimit, true);
});

test('hasCompletedStudyLocalId prevents duplicate completion submissions', () => {
  const existing: Pick<StudySession, 'localId'>[] = [{ localId: 'study-123' }];
  assert.equal(hasCompletedStudyLocalId(existing, 'study-123'), true);
  assert.equal(hasCompletedStudyLocalId(existing, 'study-456'), false);
});

test('Subject & goal normalization and Study analytics compute accurate weekly totals & streaks', () => {
  assert.equal(normalizeStudySubjectInput({ title: '   ' }), null);
  const sub = normalizeStudySubjectInput({ title: '  Algorithms   &   DS ', color: 'bad', weeklyTargetMinutes: 5000 });
  assert.deepEqual(sub, { title: 'Algorithms & DS', color: '#38bdf8', weeklyTargetMinutes: 2400 });

  const goals = normalizeStudyGoals({ dailyTargetMinutes: 45, weeklyTargetMinutes: 300 });
  const subjects: StudySubject[] = [
    { id: 's1', title: 'Systems Design', color: '#38bdf8', weeklyTargetMinutes: 180, createdAt: 1, updatedAt: 1 },
    { id: 's2', title: 'Arabic', color: '#f59e0b', weeklyTargetMinutes: 120, createdAt: 1, updatedAt: 1 },
  ];
  const sessions: StudySession[] = [
    {
      id: '1',
      localId: 'l1',
      subjectId: 's1',
      subjectTitle: 'Systems Design',
      subjectColor: '#38bdf8',
      durationSeconds: 3600,
      startedAt: 1,
      endedAt: 2,
      dateKey: '2026-12-06',
      xpAwarded: 180,
      notes: 'Caching',
    },
    {
      id: '2',
      localId: 'l2',
      subjectId: 's2',
      subjectTitle: 'Arabic',
      subjectColor: '#f59e0b',
      durationSeconds: 1800,
      startedAt: 1,
      endedAt: 2,
      dateKey: '2026-12-05',
      xpAwarded: 90,
      notes: '',
    },
    {
      id: '3',
      localId: 'l3',
      subjectId: 's2',
      subjectTitle: 'Arabic',
      subjectColor: '#f59e0b',
      durationSeconds: 1200,
      startedAt: 1,
      endedAt: 2,
      dateKey: '2026-11-29', // prior ISO week
      xpAwarded: 60,
      notes: '',
    },
  ];

  const analytics = computeStudyAnalytics({
    subjects,
    sessions,
    goals,
    todayKey: '2026-12-06',
  });

  assert.equal(analytics.todayMinutes, 60);
  assert.equal(analytics.weeklyMinutes, 90); // Dec 5 (Sat) & Dec 6 (Sun) are in same ISO week W49
  assert.equal(analytics.totalMinutes, 110);
  assert.equal(analytics.studyStreak, 2);
  assert.equal(analytics.dailyGoalPercent, 100);
  assert.equal(analytics.topSubject?.title, 'Systems Design');
});
