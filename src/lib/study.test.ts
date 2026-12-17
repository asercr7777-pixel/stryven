import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateStudySessionXp,
  classifyStudyRevisionDueState,
  classifyStudyTaskDueState,
  computeNextRevisionDate,
  computePomodoroRemainingSeconds,
  computeStudyAnalytics,
  computeStudyElapsedSeconds,
  createDefaultStudySubjects,
  createIdleStudyTimerSnapshot,
  createUuidV4,
  DAILY_STUDY_XP_CAP,
  hasCompletedStudyLocalId,
  MAX_STUDY_XP_PER_SESSION,
  parseStudyTimerSnapshot,
  pauseStudyTimerSnapshot,
  pickRecommendedNextFocus,
  reconcileStudyCollectionFromCloud,
  reconcileStudySessionsFromCloud,
  serializeStudyTimerSnapshot,
  startStudyTimerSnapshot,
  type StudyRevision,
  type StudySession,
  type StudySubject,
  type StudyTask,
} from './study';

const SAMPLE_SUBJECTS: StudySubject[] = [
  {
    id: 'subj-algo',
    title: 'Algorithms',
    description: 'Graphs & DP',
    priority: 'high',
    color: '#38bdf8',
    weeklyTargetMinutes: 180,
    targetDate: '2026-12-20',
    archived: false,
    sortOrder: 0,
    createdAt: 1000,
    updatedAt: 1000,
  },
  {
    id: 'subj-lang',
    title: 'Japanese',
    description: 'Kanji & listening',
    priority: 'medium',
    color: '#f59e0b',
    weeklyTargetMinutes: 120,
    targetDate: null,
    archived: false,
    sortOrder: 1,
    createdAt: 1001,
    updatedAt: 1001,
  },
];

test('Study XP rules enforce >=300s threshold, 3 XP/min, 180/session cap, and 600/day study cap', () => {
  const shortBlock = calculateStudySessionXp({
    durationSeconds: 299,
    todayStudyXp: 0,
    todayTotalXp: 0,
  });
  assert.equal(shortBlock.qualifiesForXp, false);
  assert.equal(shortBlock.xpAwarded, 0);

  const twentyMin = calculateStudySessionXp({
    durationSeconds: 1200,
    todayStudyXp: 0,
    todayTotalXp: 0,
  });
  assert.equal(twentyMin.qualifiesForXp, true);
  assert.equal(twentyMin.xpAwarded, 60);

  const ninetyMin = calculateStudySessionXp({
    durationSeconds: 5400,
    todayStudyXp: 0,
    todayTotalXp: 0,
  });
  assert.equal(ninetyMin.xpAwarded, MAX_STUDY_XP_PER_SESSION);

  const cappedDay = calculateStudySessionXp({
    durationSeconds: 3600,
    todayStudyXp: DAILY_STUDY_XP_CAP - 30,
    todayTotalXp: 1000,
  });
  assert.equal(cappedDay.xpAwarded, 30);
  assert.equal(cappedDay.cappedByStudyDailyLimit, true);
});

test('Study timer snapshot tracks Pomodoro countdown, pause/resume, and prevents duplicate localId logging', () => {
  const idle = createIdleStudyTimerSnapshot('subj-algo', {
    mode: 'pomodoro',
    pomodoroFocusMinutes: 25,
    pomodoroBreakMinutes: 5,
  });
  const started = startStudyTimerSnapshot(idle, 'subj-algo', 'sess-101', 10_000, {
    id: 'task-1',
    title: 'Dijkstra exercises',
  });
  const elapsedAtHalf = computeStudyElapsedSeconds(started, 10_000 + 600_000);
  assert.equal(elapsedAtHalf, 600);
  assert.equal(computePomodoroRemainingSeconds(started, elapsedAtHalf), 900);

  const paused = pauseStudyTimerSnapshot(started, 10_000 + 600_000);
  // Paused duration must never inflate elapsed seconds even if 1 hour passes while paused.
  assert.equal(computeStudyElapsedSeconds(paused, 10_000 + 4_200_000), 600);
  const serialized = serializeStudyTimerSnapshot(paused);
  assert.ok(serialized);
  const parsed = parseStudyTimerSnapshot(serialized);
  assert.equal(parsed.status, 'paused');
  assert.equal(parsed.taskId, 'task-1');
  assert.equal(parsed.accumulatedSeconds, 600);

  const resumed = startStudyTimerSnapshot(parsed, 'subj-algo', 'sess-101', 10_000 + 4_200_000);
  assert.equal(computeStudyElapsedSeconds(resumed, 10_000 + 4_200_000 + 120_000), 720);

  assert.equal(
    hasCompletedStudyLocalId(
      [
        {
          localId: 'sess-101',
        },
      ],
      'sess-101',
    ),
    true,
  );
});

test('Tasks and Revisions classify due buckets and compute honest Study analytics without mastery percentages', () => {
  const tasks: StudyTask[] = [
    {
      id: 't-1',
      localId: 't-1',
      subjectId: 'subj-algo',
      title: 'Overdue problem set',
      description: '',
      priority: 'high',
      status: 'pending',
      dueDate: '2026-12-06',
      estimatedMinutes: 45,
      completedAt: null,
      createdAt: 100,
      updatedAt: 100,
    },
    {
      id: 't-2',
      localId: 't-2',
      subjectId: 'subj-lang',
      title: 'Done task',
      description: '',
      priority: 'medium',
      status: 'completed',
      dueDate: '2026-12-08',
      estimatedMinutes: 30,
      completedAt: 200,
      createdAt: 100,
      updatedAt: 200,
    },
  ];
  const revisions: StudyRevision[] = [
    {
      id: 'r-1',
      localId: 'r-1',
      subjectId: 'subj-algo',
      topic: 'Shortest Path Proofs',
      notes: 'Review relaxation invariant',
      nextReviewDate: '2026-12-07',
      lastReviewedAt: null,
      reviewCount: 2,
      createdAt: 100,
      updatedAt: 100,
    },
  ];

  assert.equal(classifyStudyTaskDueState(tasks[0], '2026-12-08'), 'overdue');
  assert.equal(classifyStudyTaskDueState(tasks[1], '2026-12-08'), 'completed');
  assert.equal(classifyStudyRevisionDueState(revisions[0], '2026-12-08'), 'overdue');
  assert.equal(computeNextRevisionDate('2026-12-08', 2), '2026-12-11');

  const rec = pickRecommendedNextFocus({
    subjects: SAMPLE_SUBJECTS,
    tasks,
    revisions,
    todayKey: '2026-12-08',
  });
  assert.equal(rec?.kind, 'revision');
  assert.equal(rec?.title, 'Shortest Path Proofs');

  const analytics = computeStudyAnalytics({
    subjects: SAMPLE_SUBJECTS,
    sessions: [
      {
        id: 's1',
        localId: 's1',
        subjectId: 'subj-algo',
        subjectTitle: 'Algorithms',
        subjectColor: '#38bdf8',
        durationSeconds: 1800,
        startedAt: 1000,
        endedAt: 2800,
        dateKey: '2026-12-08',
        xpAwarded: 90,
        notes: '',
      },
    ],
    tasks,
    revisions,
    goals: { dailyTargetMinutes: 60, weeklyTargetMinutes: 300 },
    todayKey: '2026-12-08',
  });

  assert.equal(analytics.todayMinutes, 30);
  assert.equal(analytics.todayStudyXp, 90);
  assert.equal(analytics.tasksOverdueCount, 1);
  assert.equal(analytics.tasksCompletedCount, 1);
  assert.equal(analytics.revisionsOverdueCount, 1);
  assert.equal(analytics.totalReviewsCompleted, 2);
});

test('createUuidV4 and createDefaultStudySubjects produce Postgres-valid UUIDs', () => {
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  assert.match(createUuidV4(), uuidRe);
  const defaults = createDefaultStudySubjects();
  assert.equal(defaults.length, 2);
  for (const subject of defaults) {
    assert.match(subject.id, uuidRe);
  }
});

test('reconcileStudySessionsFromCloud resets cleared remote state and preserves only queued unsent local sessions', () => {
  const queuedSession: StudySession = {
    id: 'local-pending-1',
    localId: 'pending-local-uuid-1',
    subjectId: null,
    subjectTitle: 'Queued Session',
    subjectColor: '#38bdf8',
    durationSeconds: 900,
    startedAt: 1000,
    endedAt: 1900,
    dateKey: '2026-12-09',
    xpAwarded: 45,
    notes: '',
  };
  const clearedRemoteSession: StudySession = {
    id: 'remote-deleted-1',
    localId: 'remote-deleted-local',
    subjectId: null,
    subjectTitle: 'Old Session',
    subjectColor: '#38bdf8',
    durationSeconds: 1800,
    startedAt: 100,
    endedAt: 1900,
    dateKey: '2026-12-09',
    xpAwarded: 90,
    notes: '',
  };

  const convergedReset = reconcileStudySessionsFromCloud(
    [],
    [clearedRemoteSession],
    new Set(),
    '2026-12-09',
  );
  assert.equal(convergedReset.studySessions.length, 0);
  assert.equal(convergedReset.totalStudySeconds, 0);
  assert.equal(convergedReset.dailyStudyXp, 0);
  assert.equal(convergedReset.studyDailyXpDate, '2026-12-09');

  const convergedWithQueued = reconcileStudySessionsFromCloud(
    [
      {
        ...clearedRemoteSession,
        id: 'cloud-1',
        localId: 'cloud-local-1',
        durationSeconds: 1200,
        xpAwarded: 60,
        endedAt: 5000,
      },
    ],
    [clearedRemoteSession, queuedSession],
    new Set(['pending-local-uuid-1']),
    '2026-12-09',
  );
  assert.equal(convergedWithQueued.studySessions.length, 2);
  assert.equal(convergedWithQueued.totalStudySeconds, 2100);
  assert.equal(convergedWithQueued.dailyStudyXp, 105);
});

test('reconcileStudyCollectionFromCloud merges remote updates while honoring per-entity queued ops', () => {
  const remoteItems = [
    { id: 'item-keep-remote', title: 'Remote updated', order: 1 },
    { id: 'item-pending-update', title: 'Remote stale', order: 2 },
    { id: 'item-pending-delete', title: 'Should vanish', order: 3 },
  ];
  const localItems = [
    { id: 'item-keep-remote', title: 'Old local', order: 1 },
    { id: 'item-pending-update', title: 'Pending local edit', order: 2 },
    { id: 'item-deleted-remotely', title: 'Deleted on other device', order: 4 },
    { id: 'item-pending-create', title: 'Queued offline create', order: 0 },
  ];

  const converged = reconcileStudyCollectionFromCloud(
    remoteItems,
    localItems,
    [
      { entityId: 'item-pending-update', op: 'update' },
      { entityId: 'item-pending-delete', op: 'delete' },
      { entityId: 'item-pending-create', op: 'create' },
    ],
    (a, b) => a.order - b.order,
  );

  assert.deepEqual(converged, [
    { id: 'item-pending-create', title: 'Queued offline create', order: 0 },
    { id: 'item-keep-remote', title: 'Remote updated', order: 1 },
    { id: 'item-pending-update', title: 'Pending local edit', order: 2 },
  ]);
});

test('computeStudyAnalytics preserves past sessions across midnight rollover while separating today totals', () => {
  const analyticsAfterMidnight = computeStudyAnalytics({
    subjects: SAMPLE_SUBJECTS,
    sessions: [
      {
        id: 'yesterday-1',
        localId: 'yesterday-1',
        subjectId: 'subj-algo',
        subjectTitle: 'Algorithms',
        subjectColor: '#38bdf8',
        durationSeconds: 2400, // 40m
        startedAt: 1000,
        endedAt: 2401000,
        dateKey: '2026-12-16',
        xpAwarded: 120,
        notes: '',
      },
      {
        id: 'today-1',
        localId: 'today-1',
        subjectId: 'subj-lang',
        subjectTitle: 'Japanese',
        subjectColor: '#8C5CFF',
        durationSeconds: 900, // 15m
        startedAt: 3000000,
        endedAt: 3900000,
        dateKey: '2026-12-17',
        xpAwarded: 45,
        notes: '',
      },
    ],
    tasks: [],
    revisions: [],
    goals: { dailyTargetMinutes: 60, weeklyTargetMinutes: 300 },
    todayKey: '2026-12-17',
  });

  assert.equal(analyticsAfterMidnight.todayMinutes, 15);
  assert.equal(analyticsAfterMidnight.todayStudyXp, 45);
  // Both yesterday and today fall inside the same ISO week (2026-W51), so weekly minutes combine both cleanly
  assert.equal(analyticsAfterMidnight.weeklyMinutes, 55);
  assert.equal(analyticsAfterMidnight.totalMinutes, 55);
  assert.equal(analyticsAfterMidnight.totalSessions, 2);
});


