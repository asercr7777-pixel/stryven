import test from 'node:test';
import assert from 'node:assert/strict';
import { buildExportFilename, buildStryvenExportPayload } from './dataExport';

test('buildStryvenExportPayload includes progression, personalCode, and study while stripping secret keys', () => {
  const fixedDate = new Date('2026-12-19T12:00:00.000Z');
  const payload = buildStryvenExportPayload({
    email: 'hunter@example.com',
    state: {
      xp: 3420,
      username: 'Aria',
      access_token: 'should-not-export',
      refresh_token: 'should-not-export',
      password: 'should-not-export',
    },
    personalCode: {
      elements: [{ elementKey: 'element_01', name: 'Focus' }],
      rules: [{ id: 'r1', title: 'No phone before 8am' }],
      completions: [{ id: 'c1', points: 1 }],
    },
    study: {
      subjects: [{ id: 's1', name: 'Systems' }],
      tasks: [],
      revisions: [],
    },
    now: fixedDate,
  });

  assert.equal(payload.schemaVersion, 1);
  assert.equal(payload.exportedAt, '2026-12-19T12:00:00.000Z');
  assert.equal(payload.account.email, 'hunter@example.com');
  assert.equal(payload.progression.xp, 3420);
  assert.equal('access_token' in payload.progression, false);
  assert.equal('refresh_token' in payload.progression, false);
  assert.equal('password' in payload.progression, false);
  assert.equal(payload.personalCode.elements.length, 1);
  assert.equal(payload.personalCode.rules.length, 1);
  assert.equal(payload.personalCode.completions.length, 1);
  assert.equal(payload.study.subjects.length, 1);
});

test('buildStryvenExportPayload safely defaults missing personalCode and study sections', () => {
  const payload = buildStryvenExportPayload({
    email: null,
    state: { xp: 0 },
  });

  assert.equal(payload.account.email, null);
  assert.deepEqual(payload.personalCode, { elements: [], rules: [], completions: [] });
  assert.deepEqual(payload.study, { subjects: [], tasks: [], revisions: [] });
});

test('buildExportFilename formats UTC date deterministically', () => {
  assert.equal(buildExportFilename(new Date('2026-12-19T05:00:00.000Z')), 'stryven-backup-2026-12-19.json');
});
