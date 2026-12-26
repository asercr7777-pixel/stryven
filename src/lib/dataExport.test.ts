import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_BACKUP_BYTES,
  buildExportFilename,
  buildRestorePreview,
  buildStryvenExportPayload,
  redactSensitiveData,
  validateStryvenBackup,
} from './dataExport';

test('redactSensitiveData recursively strips secrets from nested objects, arrays, and safely handles cycles', () => {
  const input: Record<string, unknown> = {
    username: 'Aria',
    nested: {
      apiKey: 'not-sensitive-casing-test',
      api_key: 'redacted',
      service_role_key: 'redacted',
      deep: {
        authorization: 'Bearer secret',
        safeField: 'keep-me',
        custom_secret: 'redacted',
      },
    },
    items: [
      { title: 'Rule 1', access_token: 'redacted', refresh_token: 'redacted' },
      { title: 'Rule 2', password: 'redacted', jwt: 'redacted' },
    ],
  };
  input.self = input;

  const cleaned = redactSensitiveData(input) as Record<string, unknown>;
  const nested = cleaned.nested as Record<string, unknown>;
  const deep = nested.deep as Record<string, unknown>;
  const items = cleaned.items as Array<Record<string, unknown>>;

  assert.equal(cleaned.username, 'Aria');
  assert.equal('self' in cleaned, false);
  assert.equal('api_key' in nested, false);
  assert.equal('service_role_key' in nested, false);
  assert.equal('authorization' in deep, false);
  assert.equal('custom_secret' in deep, false);
  assert.equal(deep.safeField, 'keep-me');
  assert.equal('access_token' in items[0], false);
  assert.equal('refresh_token' in items[0], false);
  assert.equal('password' in items[1], false);
  assert.equal('jwt' in items[1], false);
  assert.equal(items[0].title, 'Rule 1');
});

test('buildStryvenExportPayload emits schemaVersion 2 with source metadata and redacted nested secrets', () => {
  const fixedDate = new Date('2026-12-20T12:00:00.000Z');
  const payload = buildStryvenExportPayload({
    email: 'hunter@example.com',
    source: 'cloud-reconciled',
    pendingQueueCount: 2,
    state: {
      xp: 3420,
      username: 'Aria',
      nested: {
        refresh_token: 'should-not-export',
        password: 'should-not-export',
        keep: true,
      },
    },
    training: {
      plan: { name: '6-Day Split' },
      sessions: [{ id: 'w1' }],
    },
    personalCode: {
      elements: [{ elementKey: 'element_01', name: 'Focus', api_key: 'redacted' }],
      rules: [{ id: 'r1', title: 'No phone before 8am' }],
      completions: [{ id: 'c1', points: 1 }],
    },
    study: {
      subjects: [{ id: 's1', name: 'Systems' }],
      tasks: [],
      revisions: [],
      sessions: [{ id: 'ss1', minutes: 25 }],
    },
    now: fixedDate,
  });

  assert.equal(payload.schemaVersion, 2);
  assert.equal(payload.source, 'cloud-reconciled');
  assert.equal(payload.pendingQueueCount, 2);
  assert.equal(payload.exportedAt, '2026-12-20T12:00:00.000Z');
  assert.equal(payload.account.email, 'hunter@example.com');
  assert.equal(payload.training.sessions.length, 1);
  assert.equal(payload.study.sessions.length, 1);
  const el = payload.personalCode.elements[0] as Record<string, unknown>;
  assert.equal('api_key' in el, false);
  const nested = payload.progression.nested as Record<string, unknown>;
  assert.equal('refresh_token' in nested, false);
  assert.equal(nested.keep, true);
});

test('validateStryvenBackup accepts v1 and v2 backups and rejects invalid inputs', () => {
  assert.equal(validateStryvenBackup('').ok, false);
  assert.equal(validateStryvenBackup('not json').ok, false);
  assert.equal(validateStryvenBackup('[]').ok, false);
  assert.equal(validateStryvenBackup(JSON.stringify({ schemaVersion: 99 })).ok, false);

  const v1 = validateStryvenBackup(
    JSON.stringify({
      schemaVersion: 1,
      appVersion: '2.9.4',
      account: { email: 'a@b.com' },
      personalCode: { elements: [], rules: [{ id: 'r1', title: 'Stay calm' }], completions: [] },
    }),
  );
  assert.equal(v1.ok, true);
  if (v1.ok) {
    assert.equal(v1.backup.schemaVersion, 1);
    assert.equal(v1.backup.personalCode.rules.length, 1);
  }
});

test('buildRestorePreview detects duplicates, account mismatches, and skips authoritative progression domains', () => {
  const validated = validateStryvenBackup(
    JSON.stringify({
      schemaVersion: 2,
      appVersion: '2.9.4',
      exportedAt: '2026-12-20T10:00:00.000Z',
      account: { email: 'other@example.com' },
      progression: { xp: 999999 },
      personalCode: {
        elements: [
          { id: 'old-e1', element_key: 'element_01', name: 'Deep Focus', icon: 'eye', accent_color: '#8B5CF6' },
          { id: 'old-e2', element_key: 'element_02', name: 'Discipline', icon: 'shield', accent_color: '#A855F7' },
        ],
        rules: [
          { id: 'r-existing', element_id: 'old-e1', title: 'Read 20 pages', status: 'active' },
          { id: 'r-dup-title', element_id: 'old-e1', title: 'read 20 pages', status: 'active' },
          { id: 'r-new', element_id: 'old-e2', title: 'Cold shower daily', description: 'Morning reset', status: 'active' },
        ],
        completions: [{ id: 'c1' }, { id: 'c2' }],
      },
      study: { subjects: [{ id: 's1' }], tasks: [], revisions: [], sessions: [{ id: 'ss1' }] },
      training: { sessions: [{ id: 'w1' }] },
    }),
  );
  assert.equal(validated.ok, true);
  if (!validated.ok) return;

  const preview = buildRestorePreview({
    backup: validated.backup,
    currentEmail: 'hunter@example.com',
    existingElements: [
      { id: 'cur-e1', elementKey: 'element_01', name: 'ELEMENT 01', icon: 'compass', accentColor: '#8B5CF6' },
      { id: 'cur-e2', elementKey: 'element_02', name: 'Discipline', icon: 'shield', accentColor: '#A855F7' },
    ],
    existingRules: [{ id: 'r-existing', title: 'Read 20 pages' }],
  });

  assert.equal(preview.accountMismatch, true);
  assert.equal(preview.elementsToUpdate.length, 1);
  assert.equal(preview.elementsToUpdate[0].elementKey, 'element_01');
  assert.equal(preview.rulesToCreate.length, 1);
  assert.equal(preview.rulesToCreate[0].title, 'Cold shower daily');
  assert.equal(preview.rulesToCreate[0].elementId, 'cur-e2');
  assert.equal(preview.duplicateRuleCount, 2);
  assert.equal(preview.completionRecordCount, 2);
  assert.equal(preview.studyRecordCount, 2);
  assert.equal(preview.trainingSessionCount, 1);
  assert.ok(preview.skippedAuthoritativeDomains.includes('XP & Level'));
  assert.ok(preview.skippedAuthoritativeDomains.includes('Daily XP Caps'));
  assert.ok(preview.skippedAuthoritativeDomains.includes('Leaderboard Standings'));
});

test('validateStryvenBackup rejects payloads exceeding MAX_BACKUP_BYTES', () => {
  const oversized = '{"schemaVersion":2,"pad":"' + 'a'.repeat(MAX_BACKUP_BYTES) + '"}';
  const result = validateStryvenBackup(oversized);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error, /10MB/i);
  }
});

test('buildRestorePreview plans missing Study subjects, tasks, and revisions with deduplication and sanitization', () => {
  const validated = validateStryvenBackup(
    JSON.stringify({
      schemaVersion: 2,
      appVersion: '2.9.4',
      account: { email: 'hunter@example.com' },
      study: {
        subjects: [
          { id: 'old-s1', title: 'Algorithms', priority: 'high', color: '#8C5CFF', weeklyTargetMinutes: 9999, targetDate: '2027-01-15' },
          { id: 'old-s2', title: 'Databases', priority: 'invalid', color: 'not-hex', weeklyTargetMinutes: 5, targetDate: 'bad-date' },
          { id: 'dup-s', title: 'algorithms', priority: 'low' },
        ],
        tasks: [
          { id: 'old-t1', subjectId: 'old-s1', title: 'Implement Dijkstra', priority: 'high', estimatedMinutes: 45, dueDate: '2026-12-30' },
          { id: 'existing-t', title: 'Read chapter 4' },
        ],
        revisions: [
          { id: 'old-r1', subject_id: 'old-s1', topic: 'Graph Traversals', notes: 'BFS vs DFS', next_review_date: '2027-01-02' },
          { id: 'dup-r', topic: 'graph traversals' },
        ],
        sessions: [{ id: 'ss1', minutes: 50 }, { id: 'ss2', minutes: 25 }],
      },
    }),
  );
  assert.equal(validated.ok, true);
  if (!validated.ok) return;

  const preview = buildRestorePreview({
    backup: validated.backup,
    currentEmail: 'hunter@example.com',
    existingElements: [],
    existingRules: [],
    existingStudySubjects: [{ id: 'cur-s-other', title: 'Linear Algebra' }],
    existingStudyTasks: [{ id: 'cur-t1', title: 'read chapter 4' }],
    existingStudyRevisions: [],
  });

  assert.equal(preview.studySubjectsToCreate.length, 2);
  assert.equal(preview.studySubjectsToCreate[0].legacyId, 'old-s1');
  assert.equal(preview.studySubjectsToCreate[0].weeklyTargetMinutes, 2400);
  assert.equal(preview.studySubjectsToCreate[0].targetDate, '2027-01-15');
  assert.equal(preview.studySubjectsToCreate[1].priority, 'medium');
  assert.equal(preview.studySubjectsToCreate[1].color, '#8C5CFF');
  assert.equal(preview.studySubjectsToCreate[1].weeklyTargetMinutes, 15);
  assert.equal(preview.studySubjectsToCreate[1].targetDate, null);

  assert.equal(preview.studyTasksToCreate.length, 1);
  assert.equal(preview.studyTasksToCreate[0].subjectLegacyId, 'old-s1');
  assert.equal(preview.studyTasksToCreate[0].estimatedMinutes, 45);

  assert.equal(preview.studyRevisionsToCreate.length, 1);
  assert.equal(preview.studyRevisionsToCreate[0].subjectLegacyId, 'old-s1');
  assert.equal(preview.studyRevisionsToCreate[0].nextReviewDate, '2027-01-02');

  assert.equal(preview.duplicateStudyCount, 3);
  assert.equal(preview.studySessionCount, 2);
});

test('buildExportFilename formats UTC date deterministically', () => {
  assert.equal(buildExportFilename(new Date('2026-12-20T05:00:00.000Z')), 'stryven-backup-2026-12-20.json');
});
