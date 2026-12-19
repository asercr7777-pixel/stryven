import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyLocalCompletionReversal,
  applyLocalRuleCompletion,
  computePersonalCodeSummary,
  createDefaultPersonalElements,
  ensureSevenElements,
  filterPersonalRuleHistory,
  normalizeElementPatch,
  normalizeRuleInput,
  reconcileCompletionsFromCloud,
  reconcileElementsFromCloud,
  reconcileRulesFromCloud,
  type PersonalElement,
  type PersonalRule,
  type PersonalRuleCompletion,
} from './rules';
import { coalesceSyncQueueOp, type QueuedSyncOp } from './sync';

test('always guarantees exactly seven stable personal elements with default labels', () => {
  const defaults = createDefaultPersonalElements('user-1', 1000);
  assert.equal(defaults.length, 7);
  assert.deepEqual(
    defaults.map((e) => e.elementKey),
    ['element_01', 'element_02', 'element_03', 'element_04', 'element_05', 'element_06', 'element_07'],
  );
  assert.deepEqual(
    defaults.map((e) => e.name),
    ['ELEMENT 01', 'ELEMENT 02', 'ELEMENT 03', 'ELEMENT 04', 'ELEMENT 05', 'ELEMENT 06', 'ELEMENT 07'],
  );

  // Attempting to pass an 8th bogus slot or duplicates never produces an 8th element
  const injected: PersonalElement[] = [
    ...defaults,
    {
      ...defaults[0],
      id: 'dup-id',
      name: 'DUPLICATE',
    },
    {
      ...defaults[0],
      id: 'eighth-id',
      elementKey: 'element_08' as PersonalElement['elementKey'],
      slot: 8,
      name: 'ELEMENT 08',
    },
  ];
  const ensured = ensureSevenElements(injected, 'user-1', 2000);
  assert.equal(ensured.length, 7);
  assert.equal(ensured[0].name, 'ELEMENT 01');
  assert.equal(ensured.some((e) => e.name === 'ELEMENT 08'), false);

  // Passing fewer than 7 auto-fills the missing slots cleanly
  const partial = ensureSevenElements([defaults[2], defaults[5]], 'user-1', 2000);
  assert.equal(partial.length, 7);
  assert.deepEqual(partial.map((e) => e.slot), [1, 2, 3, 4, 5, 6, 7]);
});

test('element customization validates inputs and preserves stable IDs and points', () => {
  const badName = normalizeElementPatch({ name: '   ' });
  assert.equal(badName.ok, false);

  const badColor = normalizeElementPatch({ accentColor: 'purple' });
  assert.equal(badColor.ok, false);

  const valid = normalizeElementPatch({
    name: '  Discipline   Code ',
    icon: 'sword',
    accentColor: '#a855f7',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.name, 'Discipline Code');
    assert.equal(valid.value.icon, 'sword');
    assert.equal(valid.value.accentColor, '#A855F7');
  }

  // Fallback on invalid icon id
  const sanitizedIcon = normalizeElementPatch({ icon: 'nonexistent-icon' });
  assert.equal(sanitizedIcon.ok, true);
  if (sanitizedIcon.ok) {
    assert.equal(sanitizedIcon.value.icon, 'compass');
  }
});

test('rule validation enforces non-empty title and valid element slot', () => {
  const elements = createDefaultPersonalElements('user-1', 1000);
  const validIds = new Set(elements.map((e) => e.id));

  assert.equal(normalizeRuleInput({ title: '  ', elementId: elements[0].id }, validIds).ok, false);
  assert.equal(normalizeRuleInput({ title: 'Speak calmly', elementId: 'fake-id' }, validIds).ok, false);

  const ok = normalizeRuleInput(
    {
      title: '  No complaining when things go wrong  ',
      description: 'Focus on the next constructive action.',
      elementId: elements[1].id,
    },
    validIds,
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.title, 'No complaining when things go wrong');
    assert.equal(ok.value.elementId, elements[1].id);
  }
});

test('event-based completion awards +1 point per event, allows multiple same-day events, and blocks duplicate idempotency keys', () => {
  const elements = createDefaultPersonalElements('user-1', 1000);
  const rule: PersonalRule = {
    id: 'rule-1',
    elementId: elements[0].id,
    title: 'Pause before reacting',
    description: '',
    status: 'active',
    archivedAt: null,
    createdAt: 1000,
    updatedAt: 1000,
  };

  // First legitimate completion on the same day
  const c1 = applyLocalRuleCompletion({
    rule,
    completions: [],
    idempotencyKey: 'rc_1111111111111111',
    completedAt: Date.parse('2026-12-18T09:00:00Z'),
  });
  assert.equal(c1.ok, true);
  if (!c1.ok) return;
  assert.equal(c1.alreadyRecorded, false);
  assert.equal(c1.completion.points, 1);

  // Technical retry with the EXACT same idempotency key must NOT award a second point
  const retry = applyLocalRuleCompletion({
    rule,
    completions: c1.completions,
    idempotencyKey: 'rc_1111111111111111',
    completedAt: Date.parse('2026-12-18T09:00:01Z'),
  });
  assert.equal(retry.ok, true);
  if (!retry.ok) return;
  assert.equal(retry.alreadyRecorded, true);
  assert.equal(retry.completions.length, 1);

  // Second legitimate completion on the SAME day with a NEW idempotency key MUST succeed
  const c2 = applyLocalRuleCompletion({
    rule,
    completions: retry.completions,
    idempotencyKey: 'rc_2222222222222222',
    completedAt: Date.parse('2026-12-18T14:30:00Z'),
  });
  assert.equal(c2.ok, true);
  if (!c2.ok) return;
  assert.equal(c2.alreadyRecorded, false);
  assert.equal(c2.completions.length, 2);

  // Third legitimate completion same day
  const c3 = applyLocalRuleCompletion({
    rule,
    completions: c2.completions,
    idempotencyKey: 'rc_3333333333333333',
    completedAt: Date.parse('2026-12-18T21:15:00Z'),
  });
  assert.equal(c3.ok, true);
  if (!c3.ok) return;
  const summary = computePersonalCodeSummary({ elements, rules: [rule], completions: c3.completions });
  assert.equal(summary.totalPoints, 3);
  assert.equal(summary.totalCompletions, 3);
  assert.equal(summary.elements[0].points, 3);
  assert.equal(summary.elements[0].sharePercent, 100);
});

test('reassigning a rule affects future completions only and never alters historical element points', () => {
  const elements = createDefaultPersonalElements('user-1', 1000);
  const el1 = elements[0];
  const el2 = elements[1];

  const ruleV1: PersonalRule = {
    id: 'rule-1',
    elementId: el1.id,
    title: 'Keep commitments',
    description: '',
    status: 'active',
    archivedAt: null,
    createdAt: 1000,
    updatedAt: 1000,
  };

  const first = applyLocalRuleCompletion({
    rule: ruleV1,
    completions: [],
    idempotencyKey: 'rc_aaaaaaaaaaaaaaaa',
    completedAt: 2000,
  });
  assert.equal(first.ok, true);
  if (!first.ok) return;

  // User reassigns rule from element 1 to element 2
  const ruleV2: PersonalRule = { ...ruleV1, elementId: el2.id, updatedAt: 3000 };

  const second = applyLocalRuleCompletion({
    rule: ruleV2,
    completions: first.completions,
    idempotencyKey: 'rc_bbbbbbbbbbbbbbbb',
    completedAt: 4000,
  });
  assert.equal(second.ok, true);
  if (!second.ok) return;

  const summary = computePersonalCodeSummary({
    elements,
    rules: [ruleV2],
    completions: second.completions,
  });

  // Historical event stays bound to element 1; new event belongs to element 2
  assert.equal(summary.totalPoints, 2);
  assert.equal(summary.elements[0].points, 1);
  assert.equal(summary.elements[1].points, 1);
  assert.equal(summary.elements[0].ruleCount, 0);
  assert.equal(summary.elements[1].ruleCount, 1);
});

test('archiving preserves history and points while blocking new completions until reactivated', () => {
  const elements = createDefaultPersonalElements('user-1', 1000);
  const activeRule: PersonalRule = {
    id: 'rule-arch',
    elementId: elements[2].id,
    title: 'Train through resistance',
    description: '',
    status: 'active',
    archivedAt: null,
    createdAt: 1000,
    updatedAt: 1000,
  };

  const recorded = applyLocalRuleCompletion({
    rule: activeRule,
    completions: [],
    idempotencyKey: 'rc_cccccccccccccccc',
    completedAt: 1500,
  });
  assert.equal(recorded.ok, true);
  if (!recorded.ok) return;

  const archivedRule: PersonalRule = {
    ...activeRule,
    status: 'archived',
    archivedAt: 2000,
    updatedAt: 2000,
  };

  const blocked = applyLocalRuleCompletion({
    rule: archivedRule,
    completions: recorded.completions,
    idempotencyKey: 'rc_dddddddddddddddd',
    completedAt: 2500,
  });
  assert.equal(blocked.ok, false);

  const summary = computePersonalCodeSummary({
    elements,
    rules: [archivedRule],
    completions: recorded.completions,
  });
  assert.equal(summary.totalPoints, 1);
  assert.equal(summary.archivedRules, 1);
  assert.equal(summary.activeRules, 0);
  assert.equal(summary.elements[2].points, 1);
});

test('auditable reversal deducts 1 point, keeps history record intact, and prevents double reversal', () => {
  const elements = createDefaultPersonalElements('user-1', 1000);
  const rule: PersonalRule = {
    id: 'rule-rev',
    elementId: elements[0].id,
    title: 'Stay honest under pressure',
    description: '',
    status: 'active',
    archivedAt: null,
    createdAt: 1000,
    updatedAt: 1000,
  };

  const c1 = applyLocalRuleCompletion({
    rule,
    completions: [],
    idempotencyKey: 'rc_eeeeeeeeeeeeeeee',
    completionId: 'comp-1',
    completedAt: 1000,
  });
  assert.equal(c1.ok, true);
  if (!c1.ok) return;
  const c2 = applyLocalRuleCompletion({
    rule,
    completions: c1.completions,
    idempotencyKey: 'rc_ffffffffffffffff',
    completionId: 'comp-2',
    completedAt: 2000,
  });
  assert.equal(c2.ok, true);
  if (!c2.ok) return;

  const reversed = applyLocalCompletionReversal({
    completions: c2.completions,
    completionId: 'comp-1',
    reason: 'Accidental tap',
    reversedAt: 3000,
  });
  assert.equal(reversed.ok, true);
  if (!reversed.ok) return;
  assert.equal(reversed.alreadyReversed, false);
  assert.equal(reversed.completions.length, 2); // never silently deleted
  assert.equal(reversed.completion.reversalReason, 'Accidental tap');

  // Double reversal is idempotent and does not deduct a second point
  const reversedAgain = applyLocalCompletionReversal({
    completions: reversed.completions,
    completionId: 'comp-1',
    reason: 'Second attempt',
    reversedAt: 4000,
  });
  assert.equal(reversedAgain.ok, true);
  if (!reversedAgain.ok) return;
  assert.equal(reversedAgain.alreadyReversed, true);

  const summary = computePersonalCodeSummary({
    elements,
    rules: [rule],
    completions: reversedAgain.completions,
  });
  assert.equal(summary.totalPoints, 1);
  assert.equal(summary.totalCompletions, 1);
  assert.equal(summary.totalReversedCompletions, 1);
  assert.equal(summary.elements[0].points, 1);
});

test('filterPersonalRuleHistory filters by query, element, rule status, reversed toggle, and sort order', () => {
  const elements = createDefaultPersonalElements('user-1', 1000);
  elements[0] = { ...elements[0], name: 'Discipline' };
  elements[1] = { ...elements[1], name: 'Wisdom' };

  const rules: PersonalRule[] = [
    { id: 'r1', elementId: elements[0].id, title: 'Alpha Focus', description: 'Deep work', status: 'active', archivedAt: null, createdAt: 100, updatedAt: 100 },
    { id: 'r2', elementId: elements[1].id, title: 'Beta Calm', description: 'Breathe slowly', status: 'archived', archivedAt: 500, createdAt: 100, updatedAt: 500 },
  ];

  const completions: PersonalRuleCompletion[] = [
    { id: 'c1', ruleId: 'r1', elementId: elements[0].id, ruleTitleSnapshot: 'Alpha Focus', points: 1, idempotencyKey: 'rc_0000000000000001', completedAt: 1000, reversedAt: null, reversalReason: null, reversalIdempotencyKey: null, createdAt: 1000 },
    { id: 'c2', ruleId: 'r2', elementId: elements[1].id, ruleTitleSnapshot: 'Beta Calm', points: 1, idempotencyKey: 'rc_0000000000000002', completedAt: 2000, reversedAt: null, reversalReason: null, reversalIdempotencyKey: null, createdAt: 2000 },
    { id: 'c3', ruleId: 'r1', elementId: elements[0].id, ruleTitleSnapshot: 'Alpha Focus', points: 1, idempotencyKey: 'rc_0000000000000003', completedAt: 3000, reversedAt: 3500, reversalReason: 'Mistake', reversalIdempotencyKey: 'rr_0000000000000003', createdAt: 3000 },
  ];

  const allNewest = filterPersonalRuleHistory(completions, rules, elements, {
    query: '',
    elementId: 'all',
    ruleId: 'all',
    ruleStatus: 'all',
    includeReversed: true,
    sort: 'newest',
  });
  assert.deepEqual(allNewest.map((c) => c.id), ['c3', 'c2', 'c1']);

  const hideReversed = filterPersonalRuleHistory(completions, rules, elements, {
    query: '',
    elementId: 'all',
    ruleId: 'all',
    ruleStatus: 'all',
    includeReversed: false,
    sort: 'oldest',
  });
  assert.deepEqual(hideReversed.map((c) => c.id), ['c1', 'c2']);

  const onlyWisdom = filterPersonalRuleHistory(completions, rules, elements, {
    query: 'wisdom',
    elementId: elements[1].id,
    ruleId: 'all',
    ruleStatus: 'archived',
    includeReversed: true,
    sort: 'newest',
  });
  assert.deepEqual(onlyWisdom.map((c) => c.id), ['c2']);

  const byRuleAsc = filterPersonalRuleHistory(completions, rules, elements, {
    query: '',
    elementId: 'all',
    ruleId: 'all',
    ruleStatus: 'all',
    includeReversed: false,
    sort: 'rule_asc',
  });
  assert.deepEqual(byRuleAsc.map((c) => c.id), ['c1', 'c2']);
});

test('cloud reconciliation preserves pending local edits, offline rules, and idempotent completions', () => {
  const remoteElements = createDefaultPersonalElements('user-1', 1000).map((e, i) => ({
    ...e,
    id: `db-el-${i + 1}`,
  }));
  const localElements = createDefaultPersonalElements('user-1', 2000);
  localElements[0] = { ...localElements[0], name: 'Pending Name', updatedAt: 2500 };

  const mergedElements = reconcileElementsFromCloud({
    remote: remoteElements,
    local: localElements,
    pendingElementKeys: new Set(['element_01']),
    userId: 'user-1',
  });
  assert.equal(mergedElements[0].id, 'db-el-1'); // adopts authoritative DB UUID
  assert.equal(mergedElements[0].name, 'Pending Name'); // preserves unsynced local customization

  // Regression check: on a fresh device with clock skew, untouched local defaults must NEVER overwrite cloud renames
  const remoteRenamed = createDefaultPersonalElements('user-1', 1000).map((e, i) => ({
    ...e,
    id: `db-el-${i + 1}`,
    name: i === 0 ? 'Discipline' : e.name,
  }));
  const freshPlaceholders = createDefaultPersonalElements('user-1', 999999);
  const syncedFresh = reconcileElementsFromCloud({
    remote: remoteRenamed,
    local: freshPlaceholders,
    pendingElementKeys: new Set(),
    userId: 'user-1',
  });
  assert.equal(syncedFresh[0].name, 'Discipline');

  const mergedRules = reconcileRulesFromCloud({
    remote: [
      { id: 'r-remote', elementId: 'db-el-1', title: 'Remote Rule', description: '', status: 'active', archivedAt: null, createdAt: 1000, updatedAt: 1000 },
    ],
    local: [
      { id: 'r-offline', elementId: 'db-el-1', title: 'Offline Rule', description: '', status: 'active', archivedAt: null, createdAt: 2000, updatedAt: 2000 },
      { id: 'r-stale', elementId: 'db-el-1', title: 'Deleted Elsewhere', description: '', status: 'active', archivedAt: null, createdAt: 500, updatedAt: 500 },
    ],
    pendingRuleIds: new Set(['r-offline']),
  });
  assert.deepEqual(mergedRules.map((r) => r.id).sort(), ['r-offline', 'r-remote']);

  const mergedCompletions = reconcileCompletionsFromCloud({
    remote: [
      { id: 'db-c1', ruleId: 'r-remote', elementId: 'db-el-1', ruleTitleSnapshot: 'Remote Rule', points: 1, idempotencyKey: 'rc_1111111111111111', completedAt: 1000, reversedAt: null, reversalReason: null, reversalIdempotencyKey: null, createdAt: 1000 },
    ],
    local: [
      // Duplicate of remote row with pending local reversal
      { id: 'local-c1', ruleId: 'r-remote', elementId: 'db-el-1', ruleTitleSnapshot: 'Remote Rule', points: 1, idempotencyKey: 'rc_1111111111111111', completedAt: 1000, reversedAt: 2000, reversalReason: 'Oops', reversalIdempotencyKey: 'rr_1', createdAt: 1000 },
      // Unsynced offline completion
      { id: 'local-c2', ruleId: 'r-remote', elementId: 'db-el-1', ruleTitleSnapshot: 'Remote Rule', points: 1, idempotencyKey: 'rc_2222222222222222', completedAt: 3000, reversedAt: null, reversalReason: null, reversalIdempotencyKey: null, createdAt: 3000 },
    ],
    pendingIdempotencyKeys: new Set(['rc_2222222222222222']),
    pendingReversalIds: new Set(['db-c1']),
  });
  assert.equal(mergedCompletions.length, 2);
  assert.equal(mergedCompletions[0].idempotencyKey, 'rc_2222222222222222');
  assert.equal(mergedCompletions[1].reversedAt, 2000);
});

test('sync queue keeps distinct same-day personal rule completions separate and deduplicates identical idempotency keys', () => {
  let queue: QueuedSyncOp[] = [];
  queue = coalesceSyncQueueOp(queue, {
    userId: 'user-a',
    kind: 'personal_rule_completion',
    entityId: 'rc_first_key_1234',
    op: 'create',
    payload: { ruleId: 'rule-1', idempotencyKey: 'rc_first_key_1234' },
    createdAt: 1000,
    updatedAt: 1000,
  });
  // Exact retry with same idempotencyKey coalesces
  queue = coalesceSyncQueueOp(queue, {
    userId: 'user-a',
    kind: 'personal_rule_completion',
    entityId: 'rc_first_key_1234',
    op: 'create',
    payload: { ruleId: 'rule-1', idempotencyKey: 'rc_first_key_1234' },
    createdAt: 1050,
    updatedAt: 1050,
  });
  assert.equal(queue.length, 1);

  // Second intentional completion for the SAME rule on the SAME day stays separate
  queue = coalesceSyncQueueOp(queue, {
    userId: 'user-a',
    kind: 'personal_rule_completion',
    entityId: 'rc_second_key_5678',
    op: 'create',
    payload: { ruleId: 'rule-1', idempotencyKey: 'rc_second_key_5678' },
    createdAt: 2000,
    updatedAt: 2000,
  });
  assert.equal(queue.length, 2);
});
