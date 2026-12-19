import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildMetaKey,
  buildSnapshotKey,
  mergeOfflineQueueRecords,
  type OfflineQueueRecord,
} from './offlineDb';
import { getElementAngleDegrees, polarPoint } from '../components/rules/PersonalCodeWheel';

const ROOT = process.cwd();

test('offlineDb keys strictly scope snapshots and metadata by userId', () => {
  assert.equal(buildSnapshotKey('user-a', 'rules'), 'user-a:rules');
  assert.equal(buildSnapshotKey('user-b', 'rules'), 'user-b:rules');
  assert.notEqual(buildSnapshotKey('user-a', 'store'), buildSnapshotKey('user-b', 'store'));
  assert.equal(buildMetaKey('user-a'), 'user-a:meta');
  assert.notEqual(buildMetaKey('user-a'), buildMetaKey('user-b'));
});

test('mergeOfflineQueueRecords deduplicates by id, keeps newer updatedAt, and isolates accounts', () => {
  const mk = (id: string, userId: string, createdAt: number, updatedAt: number, attempts = 0): OfflineQueueRecord => ({
    id,
    userId,
    kind: 'rule_completion',
    payload: { id },
    createdAt,
    updatedAt,
    attempts,
  });

  const localList: OfflineQueueRecord[] = [
    mk('op-1', 'alice', 100, 150, 1),
    mk('op-2', 'alice', 200, 200, 0),
    mk('op-bob', 'bob', 150, 150, 0),
  ];

  const idbList: OfflineQueueRecord[] = [
    mk('op-1', 'alice', 100, 120, 0), // older than local
    mk('op-3', 'alice', 50, 50, 0), // only in IndexedDB
    mk('op-bob-2', 'bob', 90, 90, 0),
  ];

  const mergedAlice = mergeOfflineQueueRecords('alice', localList, idbList);
  assert.deepEqual(
    mergedAlice.map((item) => item.id),
    ['op-3', 'op-1', 'op-2'],
  );
  assert.equal(mergedAlice.find((i) => i.id === 'op-1')?.updatedAt, 150);
  assert.equal(mergedAlice.find((i) => i.id === 'op-1')?.attempts, 1);

  // Confirm no cross-account leakage
  assert.equal(
    mergedAlice.some((item) => item.userId !== 'alice'),
    false,
  );
});

test('PersonalCodeWheel places 7 elements symmetrically in a true circle starting at top (-90°)', () => {
  const angles = Array.from({ length: 7 }, (_, idx) => getElementAngleDegrees(idx, 7));
  assert.equal(angles[0], -90);

  const expectedStep = 360 / 7;
  for (let i = 1; i < angles.length; i++) {
    const diff = angles[i] - angles[i - 1];
    assert.ok(Math.abs(diff - expectedStep) < 1e-9, `Expected step ${expectedStep}, got ${diff}`);
  }

  // Every node must sit at the exact same radius from center (380, 380)
  const cx = 380;
  const cy = 380;
  const r = 258;
  const points = angles.map((deg) => polarPoint(cx, cy, r, deg));
  for (const pt of points) {
    const dist = Math.hypot(pt.x - cx, pt.y - cy);
    assert.ok(Math.abs(dist - r) < 1e-6, `Expected radius ${r}, got ${dist}`);
  }

  // Top node is centered horizontally at x = 380, y = 122
  assert.ok(Math.abs(points[0].x - cx) < 1e-6);
  assert.ok(Math.abs(points[0].y - (cy - r)) < 1e-6);
});

test('Service worker precaches build manifest, caches fonts, supports background sync, and never caches Supabase/API', () => {
  const swPath = path.join(ROOT, 'public', 'sw.js');
  const sw = fs.readFileSync(swPath, 'utf8');

  assert.ok(sw.includes('/precache-manifest.json'), 'SW must load build-time precache-manifest.json');
  assert.ok(sw.includes("event.tag === 'stryven-sync'"), 'SW must handle Background Sync tag stryven-sync');
  assert.ok(sw.includes('fonts.googleapis.com') && sw.includes('fonts.gstatic.com'), 'SW must cache Google Fonts');
  assert.ok(sw.includes("url.pathname.startsWith('/api')"), 'SW must bypass /api endpoints');
  assert.ok(sw.includes("url.hostname.includes('supabase')"), 'SW must bypass Supabase traffic');
  assert.ok(sw.includes('ignoreSearch: true'), 'SW navigation fallback must match SPA shell ignoring query params');
});

test('auth signOut clears cached snapshots while preserving unsynced offline queues', () => {
  const authPath = path.join(ROOT, 'src', 'lib', 'auth.tsx');
  const auth = fs.readFileSync(authPath, 'utf8');

  assert.ok(
    auth.includes('clearUserOfflineData(previousUserId, { includePendingQueue: false })'),
    'signOut must clear user snapshots without discarding unsynced offline mutations',
  );
});

test('THE RULES CSS remains strictly isolated under .rules-page-root / .rules-dialog-scope', () => {
  const cssPath = path.join(ROOT, 'src', 'index.css');
  const css = fs.readFileSync(cssPath, 'utf8');
  const marker = 'THE RULES — ISOLATED PERSONAL CODE VISUAL IDENTITY';
  const start = css.indexOf(marker);
  assert.ok(start > 0, 'Isolated RULES CSS section header missing');

  const section = css.slice(start);
  assert.ok(section.includes('.rules-wheel-node'), 'Radial wheel node styles missing');
  assert.ok(section.includes('.rules-wheel-core'), 'Radial wheel core styles missing');
  assert.ok(section.includes('.rules-selected-panel'), 'Selected element panel styles missing');
  assert.ok(section.includes('.rules-modal-panel'), 'Scoped modal panel styles missing');
  assert.ok(section.includes('.rules-input-with-icon'), 'Search icon padding class missing');
  assert.ok(section.includes('.rules-input-auto'), 'Compact select class missing');
  assert.ok(section.includes("[data-reduced-motion='true']"), 'App reduced-motion preference missing');

  // Ensure isolated block never overrides global :root or body selectors
  assert.equal(/^\s*:root\s*\{/m.test(section), false, 'RULES CSS must not redefine :root');
  assert.equal(/^\s*body\s*\{/m.test(section), false, 'RULES CSS must not redefine body');
});
