export type PersonalElementKey =
  | 'element_01'
  | 'element_02'
  | 'element_03'
  | 'element_04'
  | 'element_05'
  | 'element_06'
  | 'element_07';

export type PersonalRuleStatus = 'active' | 'archived';

export interface PersonalElement {
  id: string;
  elementKey: PersonalElementKey;
  slot: number;
  name: string;
  icon: string;
  accentColor: string;
  createdAt: number;
  updatedAt: number;
}

export interface PersonalRule {
  id: string;
  elementId: string;
  title: string;
  description: string;
  status: PersonalRuleStatus;
  archivedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface PersonalRuleCompletion {
  id: string;
  ruleId: string;
  elementId: string;
  ruleTitleSnapshot: string;
  points: 1;
  idempotencyKey: string;
  completedAt: number;
  reversedAt: number | null;
  reversalReason: string | null;
  reversalIdempotencyKey: string | null;
  createdAt: number;
}

export interface PersonalElementStats {
  element: PersonalElement;
  points: number;
  ruleCount: number;
  activeRuleCount: number;
  completionCount: number;
  sharePercent: number;
}

export interface PersonalRuleStats {
  rule: PersonalRule;
  element: PersonalElement | undefined;
  completionCount: number;
  pointsEarned: number;
  lastCompletedAt: number | null;
}

export interface PersonalCodeSummary {
  totalRules: number;
  activeRules: number;
  archivedRules: number;
  totalCompletions: number;
  totalReversedCompletions: number;
  totalPoints: number;
  elements: PersonalElementStats[];
  rules: PersonalRuleStats[];
}

export interface RulesIconOption {
  id: string;
  label: string;
}

export const RULES_ICON_OPTIONS: readonly RulesIconOption[] = [
  { id: 'compass', label: 'Compass' },
  { id: 'shield', label: 'Shield' },
  { id: 'flame', label: 'Flame' },
  { id: 'eye', label: 'Eye' },
  { id: 'scale', label: 'Balance' },
  { id: 'anchor', label: 'Anchor' },
  { id: 'sparkles', label: 'Spark' },
  { id: 'sword', label: 'Blade' },
  { id: 'brain', label: 'Mind' },
  { id: 'heart', label: 'Heart' },
  { id: 'mountain', label: 'Peak' },
  { id: 'crown', label: 'Crown' },
  { id: 'target', label: 'Focus' },
  { id: 'feather', label: 'Discipline' },
  { id: 'sun', label: 'Light' },
  { id: 'moon', label: 'Stillness' },
] as const;

export const RULES_ACCENT_SWATCHES: readonly { hex: string; label: string }[] = [
  { hex: '#8B5CF6', label: 'Royal Violet' },
  { hex: '#A855F7', label: 'Electric Purple' },
  { hex: '#C4B5FD', label: 'Lavender' },
  { hex: '#60A5FA', label: 'Astral Blue' },
  { hex: '#818CF8', label: 'Indigo Pulse' },
  { hex: '#38BDF8', label: 'Ice Cyan' },
  { hex: '#F472B6', label: 'Rose Quartz' },
  { hex: '#2DD4BF', label: 'Abyss Teal' },
] as const;

export const ELEMENT_KEYS: readonly PersonalElementKey[] = [
  'element_01',
  'element_02',
  'element_03',
  'element_04',
  'element_05',
  'element_06',
  'element_07',
] as const;

const DEFAULT_ELEMENT_ICONS = ['compass', 'shield', 'flame', 'eye', 'scale', 'anchor', 'sparkles'] as const;
const DEFAULT_ELEMENT_COLORS = [
  '#8B5CF6',
  '#A855F7',
  '#60A5FA',
  '#9F7AEA',
  '#7C3AED',
  '#818CF8',
  '#C4B5FD',
] as const;

const ALLOWED_ICON_SET = new Set<string>(RULES_ICON_OPTIONS.map((i) => i.id));
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export const MAX_ELEMENT_NAME_LEN = 40;
export const MAX_RULE_TITLE_LEN = 120;
export const MAX_RULE_DESC_LEN = 1000;
export const MAX_REVERSAL_REASON_LEN = 300;
export const RULES_POINT_REWARD = 1 as const;

export const RULES_STORAGE_ELEMENTS_PREFIX = 'stryven-rules-elements-v1';
export const RULES_STORAGE_LIST_PREFIX = 'stryven-rules-list-v1';
export const RULES_STORAGE_COMPLETIONS_PREFIX = 'stryven-rules-completions-v1';

export function sanitizeRulesHexColor(value: string | null | undefined, fallback = '#8B5CF6'): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function sanitizeRulesIcon(value: string | null | undefined, fallback = 'compass'): string {
  const trimmed = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return ALLOWED_ICON_SET.has(trimmed) ? trimmed : fallback;
}

export function createRulesUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function createCompletionIdempotencyKey(): string {
  return `rc_${createRulesUuid().replace(/-/g, '')}`;
}

export function createReversalIdempotencyKey(): string {
  return `rr_${createRulesUuid().replace(/-/g, '')}`;
}

/**
 * Deterministic UUID v5-style fallback ID for a local user's slot before cloud seeding.
 * When Supabase returns the authoritative rows, elements match by `elementKey` (stable identity).
 */
function deterministicLocalElementId(userId: string, slot: number): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const input = `${userId}:element_0${slot}`;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= c + slot;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  const p1 = h1.toString(16).padStart(8, '0');
  const p2 = (h2 >>> 16).toString(16).padStart(4, '0');
  const p3 = (0x4000 | (h2 & 0x0fff)).toString(16).padStart(4, '0');
  const p4 = (0x8000 | ((h1 ^ h2) & 0x3fff)).toString(16).padStart(4, '0');
  const p5 = `${(h1 >>> 0).toString(16).padStart(8, '0')}${slot.toString(16).padStart(4, '0')}`;
  return `${p1}-${p2}-${p3}-${p4}-${p5}`;
}

export function createDefaultPersonalElements(userId = 'local', now = Date.now()): PersonalElement[] {
  return ELEMENT_KEYS.map((elementKey, idx) => {
    const slot = idx + 1;
    return {
      id: deterministicLocalElementId(userId, slot),
      elementKey,
      slot,
      name: `ELEMENT 0${slot}`,
      icon: DEFAULT_ELEMENT_ICONS[idx],
      accentColor: DEFAULT_ELEMENT_COLORS[idx],
      createdAt: now,
      updatedAt: now,
    };
  });
}

/**
 * Guarantees there are always EXACTLY seven stable elements ordered by slot 1..7.
 * Never creates an 8th element and never drops an existing slot.
 */
export function ensureSevenElements(
  existing: ReadonlyArray<PersonalElement>,
  userId = 'local',
  now = Date.now(),
): PersonalElement[] {
  const defaults = createDefaultPersonalElements(userId, now);
  const byKey = new Map<PersonalElementKey, PersonalElement>();
  for (const el of existing) {
    if (ELEMENT_KEYS.includes(el.elementKey) && !byKey.has(el.elementKey)) {
      byKey.set(el.elementKey, {
        ...el,
        name: el.name.trim().slice(0, MAX_ELEMENT_NAME_LEN) || `ELEMENT 0${el.slot}`,
        icon: sanitizeRulesIcon(el.icon),
        accentColor: sanitizeRulesHexColor(el.accentColor),
      });
    }
  }
  return defaults.map((fallback) => byKey.get(fallback.elementKey) ?? fallback);
}

export function normalizeElementPatch(input: {
  name?: string;
  icon?: string;
  accentColor?: string;
}): { ok: true; value: { name?: string; icon?: string; accentColor?: string } } | { ok: false; error: string } {
  const value: { name?: string; icon?: string; accentColor?: string } = {};
  if (input.name !== undefined) {
    const cleaned = input.name.trim().replace(/\s+/g, ' ').slice(0, MAX_ELEMENT_NAME_LEN);
    if (!cleaned) return { ok: false, error: 'Element name cannot be empty.' };
    value.name = cleaned;
  }
  if (input.icon !== undefined) {
    value.icon = sanitizeRulesIcon(input.icon);
  }
  if (input.accentColor !== undefined) {
    const trimmed = input.accentColor.trim();
    if (!HEX_COLOR_RE.test(trimmed)) {
      return { ok: false, error: 'Accent color must be a valid 6-digit hex code.' };
    }
    value.accentColor = trimmed.toUpperCase();
  }
  return { ok: true, value };
}

export function normalizeRuleInput(input: {
  title: string;
  description?: string;
  elementId: string;
}, validElementIds: ReadonlySet<string>):
  | { ok: true; value: { title: string; description: string; elementId: string } }
  | { ok: false; error: string } {
  const title = input.title.trim().replace(/\s+/g, ' ').slice(0, MAX_RULE_TITLE_LEN);
  if (!title) return { ok: false, error: 'Rule name is required.' };
  const description = (input.description ?? '').trim().slice(0, MAX_RULE_DESC_LEN);
  if (!input.elementId || !validElementIds.has(input.elementId)) {
    return { ok: false, error: 'Select one of the seven elements.' };
  }
  return { ok: true, value: { title, description, elementId: input.elementId } };
}

/**
 * Pure event-based ledger insert.
 * - Awards exactly +1 point.
 * - Allows unlimited legitimate completions on the same day.
 * - Blocks technical duplicate submissions carrying the exact same idempotencyKey.
 * - Binds the event to the rule's elementId AT completion time (future rule reassignment never rewrites past events).
 */
export function applyLocalRuleCompletion(params: {
  rule: PersonalRule;
  completions: ReadonlyArray<PersonalRuleCompletion>;
  idempotencyKey: string;
  completionId?: string;
  completedAt?: number;
}): {
  ok: true;
  alreadyRecorded: boolean;
  completion: PersonalRuleCompletion;
  completions: PersonalRuleCompletion[];
} | { ok: false; error: string } {
  const { rule, completions, idempotencyKey } = params;
  const cleanKey = idempotencyKey.trim();
  if (cleanKey.length < 8 || cleanKey.length > 128) {
    return { ok: false, error: 'Invalid idempotency key.' };
  }

  const existing = completions.find((c) => c.idempotencyKey === cleanKey);
  if (existing) {
    return { ok: true, alreadyRecorded: true, completion: existing, completions: [...completions] };
  }

  if (rule.status !== 'active') {
    return { ok: false, error: 'Archived rules cannot record new completions. Reactivate this rule first.' };
  }

  const ts = Number.isFinite(params.completedAt) ? Number(params.completedAt) : Date.now();
  const completion: PersonalRuleCompletion = {
    id: params.completionId ?? createRulesUuid(),
    ruleId: rule.id,
    elementId: rule.elementId,
    ruleTitleSnapshot: rule.title,
    points: RULES_POINT_REWARD,
    idempotencyKey: cleanKey,
    completedAt: ts,
    reversedAt: null,
    reversalReason: null,
    reversalIdempotencyKey: null,
    createdAt: ts,
  };

  return {
    ok: true,
    alreadyRecorded: false,
    completion,
    completions: [completion, ...completions],
  };
}

/**
 * Pure auditable reversal.
 * Never deletes completion history — marks reversedAt + reversalReason so points stay mathematically exact.
 */
export function applyLocalCompletionReversal(params: {
  completions: ReadonlyArray<PersonalRuleCompletion>;
  completionId: string;
  reason?: string;
  reversalIdempotencyKey?: string;
  reversedAt?: number;
}): {
  ok: true;
  alreadyReversed: boolean;
  completion: PersonalRuleCompletion;
  completions: PersonalRuleCompletion[];
} | { ok: false; error: string } {
  const idx = params.completions.findIndex((c) => c.id === params.completionId);
  if (idx < 0) return { ok: false, error: 'Completion record not found.' };

  const current = params.completions[idx];
  if (current.reversedAt !== null) {
    return { ok: true, alreadyReversed: true, completion: current, completions: [...params.completions] };
  }

  const cleanReason = (params.reason ?? '').trim().slice(0, MAX_REVERSAL_REASON_LEN) || 'Reversed by user';
  const updated: PersonalRuleCompletion = {
    ...current,
    reversedAt: Number.isFinite(params.reversedAt) ? Number(params.reversedAt) : Date.now(),
    reversalReason: cleanReason,
    reversalIdempotencyKey: params.reversalIdempotencyKey ?? createReversalIdempotencyKey(),
  };

  const next = [...params.completions];
  next[idx] = updated;
  return { ok: true, alreadyReversed: false, completion: updated, completions: next };
}

/**
 * Single source of truth for THE RULES dashboard AND Hunter Profile.
 * Points are ALWAYS computed dynamically from non-reversed ledger events.
 */
export function computePersonalCodeSummary(params: {
  elements: ReadonlyArray<PersonalElement>;
  rules: ReadonlyArray<PersonalRule>;
  completions: ReadonlyArray<PersonalRuleCompletion>;
}): PersonalCodeSummary {
  const elementMap = new Map<string, PersonalElement>();
  const orderedElements = [...params.elements].sort((a, b) => a.slot - b.slot).slice(0, 7);
  for (const el of orderedElements) elementMap.set(el.id, el);

  const elementPointsMap = new Map<string, number>();
  const elementCompletionsMap = new Map<string, number>();
  const ruleCompletionCountMap = new Map<string, number>();
  const rulePointsMap = new Map<string, number>();
  const ruleLastCompletedMap = new Map<string, number>();

  let totalCompletions = 0;
  let totalReversedCompletions = 0;
  let totalPoints = 0;

  for (const c of params.completions) {
    if (c.reversedAt !== null) {
      totalReversedCompletions += 1;
      continue;
    }
    const pts = c.points === 1 ? 1 : 1;
    totalCompletions += 1;
    totalPoints += pts;

    elementPointsMap.set(c.elementId, (elementPointsMap.get(c.elementId) ?? 0) + pts);
    elementCompletionsMap.set(c.elementId, (elementCompletionsMap.get(c.elementId) ?? 0) + 1);

    ruleCompletionCountMap.set(c.ruleId, (ruleCompletionCountMap.get(c.ruleId) ?? 0) + 1);
    rulePointsMap.set(c.ruleId, (rulePointsMap.get(c.ruleId) ?? 0) + pts);
    const prevLast = ruleLastCompletedMap.get(c.ruleId) ?? 0;
    if (c.completedAt > prevLast) ruleLastCompletedMap.set(c.ruleId, c.completedAt);
  }

  const ruleCountByElement = new Map<string, number>();
  const activeRuleCountByElement = new Map<string, number>();
  let activeRules = 0;
  let archivedRules = 0;

  for (const r of params.rules) {
    ruleCountByElement.set(r.elementId, (ruleCountByElement.get(r.elementId) ?? 0) + 1);
    if (r.status === 'active') {
      activeRules += 1;
      activeRuleCountByElement.set(r.elementId, (activeRuleCountByElement.get(r.elementId) ?? 0) + 1);
    } else {
      archivedRules += 1;
    }
  }

  const elements: PersonalElementStats[] = orderedElements.map((el) => {
    const points = elementPointsMap.get(el.id) ?? 0;
    return {
      element: el,
      points,
      ruleCount: ruleCountByElement.get(el.id) ?? 0,
      activeRuleCount: activeRuleCountByElement.get(el.id) ?? 0,
      completionCount: elementCompletionsMap.get(el.id) ?? 0,
      sharePercent: totalPoints > 0 ? Math.round((points / totalPoints) * 100) : 0,
    };
  });

  const rules: PersonalRuleStats[] = [...params.rules]
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    })
    .map((rule) => ({
      rule,
      element: elementMap.get(rule.elementId),
      completionCount: ruleCompletionCountMap.get(rule.id) ?? 0,
      pointsEarned: rulePointsMap.get(rule.id) ?? 0,
      lastCompletedAt: ruleLastCompletedMap.get(rule.id) ?? null,
    }));

  return {
    totalRules: params.rules.length,
    activeRules,
    archivedRules,
    totalCompletions,
    totalReversedCompletions,
    totalPoints,
    elements,
    rules,
  };
}

/**
 * Reconciles cloud elements with local pending element edits (preserving local edits until synced).
 */
export function reconcileElementsFromCloud(params: {
  remote: ReadonlyArray<PersonalElement>;
  local: ReadonlyArray<PersonalElement>;
  pendingElementKeys: ReadonlySet<string>;
  userId: string;
}): PersonalElement[] {
  const localByKey = new Map<PersonalElementKey, PersonalElement>();
  for (const el of params.local) localByKey.set(el.elementKey, el);

  const merged = params.remote.map((rem) => {
    const loc = localByKey.get(rem.elementKey);
    // Preserve local customization strictly when an unsynced mutation is pending for this slot.
    // Untouched local placeholders on a fresh device (even with a newer client clock) must never
    // overwrite the authoritative renamed element stored in Supabase.
    if (loc && params.pendingElementKeys.has(rem.elementKey)) {
      return { ...loc, id: rem.id };
    }
    return rem;
  });

  return ensureSevenElements(merged, params.userId);
}

/**
 * Reconciles cloud rules with local pending mutations without losing newly created offline rules.
 */
export function reconcileRulesFromCloud(params: {
  remote: ReadonlyArray<PersonalRule>;
  local: ReadonlyArray<PersonalRule>;
  pendingRuleIds: ReadonlySet<string>;
}): PersonalRule[] {
  const map = new Map<string, PersonalRule>();
  for (const rem of params.remote) map.set(rem.id, rem);
  for (const loc of params.local) {
    if (params.pendingRuleIds.has(loc.id)) {
      map.set(loc.id, loc);
    } else if (!map.has(loc.id)) {
      // Drop rules not present remotely once synced
      continue;
    } else {
      const rem = map.get(loc.id)!;
      if (loc.updatedAt > rem.updatedAt + 500) {
        map.set(loc.id, loc);
      }
    }
  }
  return Array.from(map.values());
}

/**
 * Reconciles cloud completion ledger with queued offline events using idempotencyKey deduplication.
 * Never silently drops an unsynced local completion and never double-counts a synced one.
 */
export function reconcileCompletionsFromCloud(params: {
  remote: ReadonlyArray<PersonalRuleCompletion>;
  local: ReadonlyArray<PersonalRuleCompletion>;
  pendingIdempotencyKeys: ReadonlySet<string>;
  pendingReversalIds: ReadonlySet<string>;
}): PersonalRuleCompletion[] {
  const byIdemKey = new Map<string, PersonalRuleCompletion>();
  for (const rem of params.remote) {
    byIdemKey.set(rem.idempotencyKey, rem);
  }
  for (const loc of params.local) {
    const existing = byIdemKey.get(loc.idempotencyKey);
    if (!existing) {
      if (params.pendingIdempotencyKeys.has(loc.idempotencyKey)) {
        byIdemKey.set(loc.idempotencyKey, loc);
      }
      continue;
    }
    if (params.pendingReversalIds.has(existing.id) && loc.reversedAt !== null && existing.reversedAt === null) {
      byIdemKey.set(loc.idempotencyKey, {
        ...existing,
        reversedAt: loc.reversedAt,
        reversalReason: loc.reversalReason,
        reversalIdempotencyKey: loc.reversalIdempotencyKey,
      });
    }
  }
  return Array.from(byIdemKey.values()).sort((a, b) => b.completedAt - a.completedAt);
}

// --- User-scoped local cache helpers (offline-first fallback, strictly keyed by userId) ---
function storageAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function readLocalPersonalElements(userId: string | null): PersonalElement[] {
  if (!userId || !storageAvailable()) return [];
  try {
    const raw = window.localStorage.getItem(`${RULES_STORAGE_ELEMENTS_PREFIX}:${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PersonalElement[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalPersonalElements(userId: string | null, elements: ReadonlyArray<PersonalElement>): void {
  if (!userId || !storageAvailable()) return;
  try {
    window.localStorage.setItem(`${RULES_STORAGE_ELEMENTS_PREFIX}:${userId}`, JSON.stringify(elements));
  } catch {
    /* ignore storage quota failures */
  }
}

export function readLocalPersonalRules(userId: string | null): PersonalRule[] {
  if (!userId || !storageAvailable()) return [];
  try {
    const raw = window.localStorage.getItem(`${RULES_STORAGE_LIST_PREFIX}:${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PersonalRule[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalPersonalRules(userId: string | null, rules: ReadonlyArray<PersonalRule>): void {
  if (!userId || !storageAvailable()) return;
  try {
    window.localStorage.setItem(`${RULES_STORAGE_LIST_PREFIX}:${userId}`, JSON.stringify(rules));
  } catch {
    /* ignore */
  }
}

export function readLocalPersonalCompletions(userId: string | null): PersonalRuleCompletion[] {
  if (!userId || !storageAvailable()) return [];
  try {
    const raw = window.localStorage.getItem(`${RULES_STORAGE_COMPLETIONS_PREFIX}:${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PersonalRuleCompletion[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalPersonalCompletions(
  userId: string | null,
  completions: ReadonlyArray<PersonalRuleCompletion>,
): void {
  if (!userId || !storageAvailable()) return;
  try {
    window.localStorage.setItem(`${RULES_STORAGE_COMPLETIONS_PREFIX}:${userId}`, JSON.stringify(completions));
  } catch {
    /* ignore */
  }
}

export interface HistoryFilterOptions {
  query: string;
  elementId: string; // 'all' | element.id
  ruleId: string; // 'all' | rule.id
  ruleStatus: 'all' | PersonalRuleStatus;
  includeReversed: boolean;
  sort: 'newest' | 'oldest' | 'rule_asc';
}

export function filterPersonalRuleHistory(
  completions: ReadonlyArray<PersonalRuleCompletion>,
  rules: ReadonlyArray<PersonalRule>,
  elements: ReadonlyArray<PersonalElement>,
  options: HistoryFilterOptions,
): PersonalRuleCompletion[] {
  const ruleMap = new Map<string, PersonalRule>();
  for (const r of rules) ruleMap.set(r.id, r);
  const elementMap = new Map<string, PersonalElement>();
  for (const e of elements) elementMap.set(e.id, e);

  const q = options.query.trim().toLowerCase();

  const filtered = completions.filter((c) => {
    if (!options.includeReversed && c.reversedAt !== null) return false;
    if (options.elementId !== 'all' && c.elementId !== options.elementId) return false;
    if (options.ruleId !== 'all' && c.ruleId !== options.ruleId) return false;

    const rule = ruleMap.get(c.ruleId);
    if (options.ruleStatus !== 'all' && rule && rule.status !== options.ruleStatus) return false;

    if (q) {
      const element = elementMap.get(c.elementId);
      const haystack = `${c.ruleTitleSnapshot} ${rule?.title ?? ''} ${rule?.description ?? ''} ${element?.name ?? ''} ${c.reversalReason ?? ''}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  if (options.sort === 'oldest') {
    return [...filtered].sort((a, b) => a.completedAt - b.completedAt);
  }
  if (options.sort === 'rule_asc') {
    return [...filtered].sort((a, b) => {
      const nameA = ruleMap.get(a.ruleId)?.title ?? a.ruleTitleSnapshot;
      const nameB = ruleMap.get(b.ruleId)?.title ?? b.ruleTitleSnapshot;
      const cmp = nameA.localeCompare(nameB);
      return cmp !== 0 ? cmp : b.completedAt - a.completedAt;
    });
  }
  return [...filtered].sort((a, b) => b.completedAt - a.completedAt);
}

export function formatRulesTimestamp(ms: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

export function formatRulesDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString();
  }
}
