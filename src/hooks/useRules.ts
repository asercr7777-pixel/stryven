import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../lib/auth';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { isMissingSchemaError } from '../lib/progression';
import {
  enqueueSyncOp,
  hydrateSyncQueueFromIndexedDb,
  isNetworkSyncError,
  isOpReadyForRetry,
  markSyncOpFailure,
  readSyncQueue,
  removeSyncOp,
  reportDomainSync,
  SYNC_RETRY_REQUEST_EVENT,
} from '../lib/sync';
import { loadOfflineSnapshot, saveOfflineSnapshot } from '../lib/offlineDb';
import {
  applyLocalCompletionReversal,
  applyLocalRuleCompletion,
  computePersonalCodeSummary,
  createCompletionIdempotencyKey,
  createReversalIdempotencyKey,
  createRulesUuid,
  ensureSevenElements,
  normalizeElementPatch,
  normalizeRuleInput,
  readLocalPersonalCompletions,
  readLocalPersonalElements,
  readLocalPersonalRules,
  reconcileCompletionsFromCloud,
  reconcileElementsFromCloud,
  reconcileRulesFromCloud,
  sanitizeRulesHexColor,
  sanitizeRulesIcon,
  writeLocalPersonalCompletions,
  writeLocalPersonalElements,
  writeLocalPersonalRules,
  type PersonalCodeSummary,
  type PersonalElement,
  type PersonalElementKey,
  type PersonalRule,
  type PersonalRuleCompletion,
} from '../lib/rules';
import { emitShadowAchievement, RULE_MILESTONES } from '../lib/shadow/events';

interface CloudElementRow {
  id: string;
  element_key: string;
  slot: number;
  name: string;
  icon: string;
  accent_color: string;
  created_at?: string | null;
  updated_at?: string | null;
}

interface CloudRuleRow {
  id: string;
  element_id: string;
  title: string;
  description?: string | null;
  status: string;
  archived_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

interface CloudCompletionRow {
  id: string;
  rule_id: string;
  element_id: string;
  rule_title_snapshot: string;
  points: number;
  idempotency_key: string;
  completed_at: string;
  reversed_at?: string | null;
  reversal_reason?: string | null;
  reversal_idempotency_key?: string | null;
  created_at?: string | null;
}

const RULES_SYNC_EVENT = 'stryven-rules-state-updated';

let missingRulesSchemaUserId: string | null = null;

function isMissingRulesSchema(error: unknown): boolean {
  return (
    isMissingSchemaError(error, 'personal_elements') ||
    isMissingSchemaError(error, 'personal_rules') ||
    isMissingSchemaError(error, 'personal_rule_completions') ||
    isMissingSchemaError(error, 'ensure_personal_elements') ||
    isMissingSchemaError(error, 'record_personal_rule_completion') ||
    isMissingSchemaError(error, 'reverse_personal_rule_completion')
  );
}

function mapElementRow(row: CloudElementRow): PersonalElement {
  return {
    id: row.id,
    elementKey: row.element_key as PersonalElementKey,
    slot: Number(row.slot),
    name: row.name,
    icon: sanitizeRulesIcon(row.icon),
    accentColor: sanitizeRulesHexColor(row.accent_color),
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
  };
}

function mapRuleRow(row: CloudRuleRow): PersonalRule {
  return {
    id: row.id,
    elementId: row.element_id,
    title: row.title,
    description: row.description ?? '',
    status: row.status === 'archived' ? 'archived' : 'active',
    archivedAt: row.archived_at ? new Date(row.archived_at).getTime() : null,
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
  };
}

function mapCompletionRow(row: CloudCompletionRow): PersonalRuleCompletion {
  return {
    id: row.id,
    ruleId: row.rule_id,
    elementId: row.element_id,
    ruleTitleSnapshot: row.rule_title_snapshot,
    points: 1,
    idempotencyKey: row.idempotency_key,
    completedAt: new Date(row.completed_at).getTime(),
    reversedAt: row.reversed_at ? new Date(row.reversed_at).getTime() : null,
    reversalReason: row.reversal_reason ?? null,
    reversalIdempotencyKey: row.reversal_idempotency_key ?? null,
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
  };
}

function broadcastRulesUpdate(userId: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(RULES_SYNC_EVENT, { detail: { userId } }));
  }
}

export interface RulesMutationResult<T = void> {
  ok: boolean;
  error?: string;
  synced: boolean;
  missingMigration?: boolean;
  data?: T;
}

export interface UseRulesResult {
  elements: PersonalElement[];
  rules: PersonalRule[];
  completions: PersonalRuleCompletion[];
  summary: PersonalCodeSummary;
  loading: boolean;
  syncing: boolean;
  cloudError: string | null;
  missingMigration: boolean;
  cloudConfigured: boolean;
  pendingCount: number;
  refresh: () => Promise<void>;
  updateElement: (
    elementId: string,
    patch: { name?: string; icon?: string; accentColor?: string },
  ) => Promise<RulesMutationResult<PersonalElement>>;
  createRule: (input: {
    title: string;
    description?: string;
    elementId: string;
  }) => Promise<RulesMutationResult<PersonalRule>>;
  updateRule: (
    ruleId: string,
    patch: { title?: string; description?: string; elementId?: string },
  ) => Promise<RulesMutationResult<PersonalRule>>;
  setRuleStatus: (
    ruleId: string,
    status: 'active' | 'archived',
  ) => Promise<RulesMutationResult<PersonalRule>>;
  recordCompletion: (
    ruleId: string,
    idempotencyKey?: string,
  ) => Promise<RulesMutationResult<{ completion: PersonalRuleCompletion; alreadyRecorded: boolean }>>;
  reverseCompletion: (
    completionId: string,
    reason?: string,
  ) => Promise<RulesMutationResult<{ completion: PersonalRuleCompletion; alreadyReversed: boolean }>>;
}

export function useRules(): UseRulesResult {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const cloudConfigured = isSupabaseConfigured();

  const [elements, setElements] = useState<PersonalElement[]>(() =>
    userId ? ensureSevenElements(readLocalPersonalElements(userId), userId) : [],
  );
  const [rules, setRules] = useState<PersonalRule[]>(() =>
    userId ? readLocalPersonalRules(userId) : [],
  );
  const [completions, setCompletions] = useState<PersonalRuleCompletion[]>(() =>
    userId ? readLocalPersonalCompletions(userId) : [],
  );
  const [loading, setLoading] = useState<boolean>(Boolean(userId));
  const [syncing, setSyncing] = useState<boolean>(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [missingMigration, setMissingMigration] = useState<boolean>(false);

  const elementsRef = useRef<PersonalElement[]>(elements);
  const rulesRef = useRef<PersonalRule[]>(rules);
  const completionsRef = useRef<PersonalRuleCompletion[]>(completions);
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const flushingRef = useRef<boolean>(false);

  elementsRef.current = elements;
  rulesRef.current = rules;
  completionsRef.current = completions;

  const commitState = useCallback(
    (next: {
      elements?: PersonalElement[];
      rules?: PersonalRule[];
      completions?: PersonalRuleCompletion[];
    }) => {
      if (!userId) return;
      if (next.elements) {
        elementsRef.current = next.elements;
        setElements(next.elements);
        writeLocalPersonalElements(userId, next.elements);
      }
      if (next.rules) {
        rulesRef.current = next.rules;
        setRules(next.rules);
        writeLocalPersonalRules(userId, next.rules);
      }
      if (next.completions) {
        completionsRef.current = next.completions;
        setCompletions(next.completions);
        writeLocalPersonalCompletions(userId, next.completions);
      }
      // Mirror structured Personal Code snapshot durably into IndexedDB
      void saveOfflineSnapshot(userId, 'rules', {
        elements: elementsRef.current,
        rules: rulesRef.current,
        completions: completionsRef.current,
      });
      broadcastRulesUpdate(userId);
    },
    [userId],
  );

  // Listen to same-tab updates from other mounted consumers (e.g. Hunter Profile & THE RULES view)
  useEffect(() => {
    if (!userId || typeof window === 'undefined') return;
    const onRulesUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<{ userId?: string }>).detail;
      if (detail?.userId && detail.userId !== userId) return;
      const localEls = ensureSevenElements(readLocalPersonalElements(userId), userId);
      const localRules = readLocalPersonalRules(userId);
      const localComp = readLocalPersonalCompletions(userId);
      setElements(localEls);
      setRules(localRules);
      setCompletions(localComp);
      elementsRef.current = localEls;
      rulesRef.current = localRules;
      completionsRef.current = localComp;
    };
    window.addEventListener(RULES_SYNC_EVENT, onRulesUpdated);
    return () => window.removeEventListener(RULES_SYNC_EVENT, onRulesUpdated);
  }, [userId]);

  const flushQueue = useCallback(async (force = false): Promise<boolean> => {
    if (!userId || !cloudConfigured || flushingRef.current) return false;
    if (missingRulesSchemaUserId === userId) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

    const allRulesOps = readSyncQueue(userId).filter(
      (op) =>
        op.kind === 'personal_element' ||
        op.kind === 'personal_rule' ||
        op.kind === 'personal_rule_completion' ||
        op.kind === 'personal_rule_reversal',
    );
    if (allRulesOps.length === 0) return true;
    const queue = force ? allRulesOps : allRulesOps.filter((op) => isOpReadyForRetry(op));
    if (queue.length === 0) return false;

    flushingRef.current = true;
    setSyncing(true);
    reportDomainSync('rules', { status: 'syncing', detail: 'Syncing Personal Code…' });
    let hadError = false;

    try {
      // Order: elements -> rules -> completions -> reversals
      const priority: Record<string, number> = {
        personal_element: 1,
        personal_rule: 2,
        personal_rule_completion: 3,
        personal_rule_reversal: 4,
      };
      const sorted = [...queue].sort((a, b) => {
        const pa = priority[a.kind] ?? 9;
        const pb = priority[b.kind] ?? 9;
        return pa !== pb ? pa - pb : a.createdAt - b.createdAt;
      });

      for (const op of sorted) {
        if (op.kind === 'personal_element') {
          const { error } = await supabase
            .from('personal_elements')
            .update({
              name: String(op.payload.name ?? ''),
              icon: String(op.payload.icon ?? 'compass'),
              accent_color: String(op.payload.accentColor ?? '#8B5CF6'),
            })
            .eq('user_id', userId)
            .eq('element_key', String(op.entityId ?? ''));

          if (error) {
            if (isMissingRulesSchema(error)) {
              missingRulesSchemaUserId = userId;
              setMissingMigration(true);
              setCloudError('Personal Code database migration has not been applied to Supabase yet.');
              reportDomainSync('rules', {
                status: 'error',
                missingMigration: true,
                lastError: 'Migration 20261218000000_create_personal_code_rules.sql required',
                detail: 'Personal Code tables missing in Supabase',
              });
              return false;
            }
            markSyncOpFailure(userId, op.id, error.message);
            hadError = true;
            continue;
          }
          removeSyncOp(userId, op.id);
        } else if (op.kind === 'personal_rule') {
          const p = op.payload;
          const rowPayload = {
            id: String(p.id),
            user_id: userId,
            element_id: String(p.elementId),
            title: String(p.title),
            description: String(p.description ?? ''),
            status: p.status === 'archived' ? 'archived' : 'active',
            archived_at: p.archivedAt ? new Date(Number(p.archivedAt)).toISOString() : null,
          };
          const { error } =
            op.op === 'create'
              ? await supabase.from('personal_rules').upsert(rowPayload, { onConflict: 'id' })
              : await supabase
                  .from('personal_rules')
                  .update({
                    element_id: rowPayload.element_id,
                    title: rowPayload.title,
                    description: rowPayload.description,
                    status: rowPayload.status,
                    archived_at: rowPayload.archived_at,
                  })
                  .eq('id', rowPayload.id)
                  .eq('user_id', userId);

          if (error) {
            if (isMissingRulesSchema(error)) {
              missingRulesSchemaUserId = userId;
              setMissingMigration(true);
              return false;
            }
            markSyncOpFailure(userId, op.id, error.message);
            hadError = true;
            continue;
          }
          removeSyncOp(userId, op.id);
        } else if (op.kind === 'personal_rule_completion') {
          const p = op.payload;
          const { error } = await supabase.rpc('record_personal_rule_completion', {
            p_rule_id: String(p.ruleId),
            p_idempotency_key: String(p.idempotencyKey),
            p_completed_at: p.completedAt ? new Date(Number(p.completedAt)).toISOString() : new Date().toISOString(),
          });
          if (error) {
            if (isMissingRulesSchema(error)) {
              missingRulesSchemaUserId = userId;
              setMissingMigration(true);
              return false;
            }
            markSyncOpFailure(userId, op.id, error.message);
            hadError = true;
            continue;
          }
          removeSyncOp(userId, op.id);
        } else if (op.kind === 'personal_rule_reversal') {
          const p = op.payload;
          const { error } = await supabase.rpc('reverse_personal_rule_completion', {
            p_completion_id: String(p.completionId),
            p_reason: p.reason ? String(p.reason) : null,
            p_idempotency_key: p.reversalIdempotencyKey ? String(p.reversalIdempotencyKey) : null,
          });
          if (error) {
            if (isMissingRulesSchema(error)) {
              missingRulesSchemaUserId = userId;
              setMissingMigration(true);
              return false;
            }
            markSyncOpFailure(userId, op.id, error.message);
            hadError = true;
            continue;
          }
          removeSyncOp(userId, op.id);
        }
      }

      if (!hadError) {
        setCloudError(null);
        reportDomainSync('rules', {
          status: 'saved',
          detail: 'Personal Code synced',
          lastSyncedAt: Date.now(),
          lastError: null,
          missingMigration: false,
        });
      }
      return !hadError;
    } finally {
      flushingRef.current = false;
      setSyncing(false);
    }
  }, [userId, cloudConfigured]);

  const loadFromCloud = useCallback(async () => {
    if (!userId) {
      setElements([]);
      setRules([]);
      setCompletions([]);
      setLoading(false);
      return;
    }

    let localEls = ensureSevenElements(readLocalPersonalElements(userId), userId);
    let localRules = readLocalPersonalRules(userId);
    let localCompletions = readLocalPersonalCompletions(userId);

    // Hydrate from IndexedDB if localStorage was cleared or missing
    const idbSnap = await loadOfflineSnapshot<{
      elements?: PersonalElement[];
      rules?: PersonalRule[];
      completions?: PersonalRuleCompletion[];
    }>(userId, 'rules');
    if (idbSnap?.data) {
      if (readLocalPersonalElements(userId).length === 0 && Array.isArray(idbSnap.data.elements) && idbSnap.data.elements.length > 0) {
        localEls = ensureSevenElements(idbSnap.data.elements, userId);
        writeLocalPersonalElements(userId, localEls);
      }
      if (localRules.length === 0 && Array.isArray(idbSnap.data.rules) && idbSnap.data.rules.length > 0) {
        localRules = idbSnap.data.rules;
        writeLocalPersonalRules(userId, localRules);
      }
      if (localCompletions.length === 0 && Array.isArray(idbSnap.data.completions) && idbSnap.data.completions.length > 0) {
        localCompletions = idbSnap.data.completions;
        writeLocalPersonalCompletions(userId, localCompletions);
      }
    }

    setElements(localEls);
    setRules(localRules);
    setCompletions(localCompletions);
    elementsRef.current = localEls;
    rulesRef.current = localRules;
    completionsRef.current = localCompletions;

    // Ensure durable IndexedDB queue items are merged before flushing
    await hydrateSyncQueueFromIndexedDb(userId);

    if (!cloudConfigured) {
      setLoading(false);
      setMissingMigration(false);
      setCloudError(null);
      reportDomainSync('rules', {
        status: 'local',
        detail: 'Local workspace · not cloud-synced',
        missingMigration: false,
        lastError: null,
      });
      return;
    }

    setLoading(true);
    try {
      await flushQueue();

      const elRes = await supabase.rpc('ensure_personal_elements');
      if (elRes.error) {
        if (isMissingRulesSchema(elRes.error)) {
          missingRulesSchemaUserId = userId;
          setMissingMigration(true);
          setCloudError(
            'Database migration 20261218000000_create_personal_code_rules.sql has not been applied to your Supabase project yet. Changes stay saved locally on this device until applied.',
          );
          reportDomainSync('rules', {
            status: 'error',
            missingMigration: true,
            lastError: 'Personal Code migration pending',
            detail: 'Migration required for THE RULES cloud sync',
          });
          return;
        }
        throw elRes.error;
      }

      missingRulesSchemaUserId = null;
      setMissingMigration(false);

      const [rulesRes, compRes] = await Promise.all([
        supabase
          .from('personal_rules')
          .select('id, element_id, title, description, status, archived_at, created_at, updated_at')
          .eq('user_id', userId)
          .order('updated_at', { ascending: false }),
        supabase
          .from('personal_rule_completions')
          .select(
            'id, rule_id, element_id, rule_title_snapshot, points, idempotency_key, completed_at, reversed_at, reversal_reason, reversal_idempotency_key, created_at',
          )
          .eq('user_id', userId)
          .order('completed_at', { ascending: false }),
      ]);

      if (rulesRes.error) throw rulesRes.error;
      if (compRes.error) throw compRes.error;

      const queue = readSyncQueue(userId);
      const pendingElementKeys = new Set(
        queue.filter((o) => o.kind === 'personal_element' && o.entityId).map((o) => o.entityId!),
      );
      const pendingRuleIds = new Set(
        queue.filter((o) => o.kind === 'personal_rule' && o.entityId).map((o) => o.entityId!),
      );
      const pendingIdemKeys = new Set(
        queue.filter((o) => o.kind === 'personal_rule_completion' && o.entityId).map((o) => o.entityId!),
      );
      const pendingReversalIds = new Set(
        queue.filter((o) => o.kind === 'personal_rule_reversal' && o.entityId).map((o) => o.entityId!),
      );

      const remoteElements = (Array.isArray(elRes.data) ? (elRes.data as CloudElementRow[]) : []).map(mapElementRow);
      const remoteRules = (Array.isArray(rulesRes.data) ? (rulesRes.data as CloudRuleRow[]) : []).map(mapRuleRow);
      const remoteCompletions = (Array.isArray(compRes.data) ? (compRes.data as CloudCompletionRow[]) : []).map(mapCompletionRow);

      // Remap local rule/completion references if elements transitioned from deterministic local IDs to real DB UUIDs
      const elementKeyByLocalId = new Map<string, PersonalElementKey>();
      for (const el of localEls) elementKeyByLocalId.set(el.id, el.elementKey);
      const remoteIdByKey = new Map<PersonalElementKey, string>();
      for (const el of remoteElements) remoteIdByKey.set(el.elementKey, el.id);

      const normalizedLocalRules = localRules.map((r) => {
        const key = elementKeyByLocalId.get(r.elementId);
        const mappedId = key ? remoteIdByKey.get(key) : undefined;
        return mappedId ? { ...r, elementId: mappedId } : r;
      });
      const normalizedLocalCompletions = localCompletions.map((c) => {
        const key = elementKeyByLocalId.get(c.elementId);
        const mappedId = key ? remoteIdByKey.get(key) : undefined;
        return mappedId ? { ...c, elementId: mappedId } : c;
      });

      const mergedElements = reconcileElementsFromCloud({
        remote: remoteElements,
        local: localEls,
        pendingElementKeys,
        userId,
      });
      const mergedRules = reconcileRulesFromCloud({
        remote: remoteRules,
        local: normalizedLocalRules,
        pendingRuleIds,
      });
      const mergedCompletions = reconcileCompletionsFromCloud({
        remote: remoteCompletions,
        local: normalizedLocalCompletions,
        pendingIdempotencyKeys: pendingIdemKeys,
        pendingReversalIds,
      });

      commitState({
        elements: mergedElements,
        rules: mergedRules,
        completions: mergedCompletions,
      });
      setCloudError(null);
      reportDomainSync('rules', {
        status: queue.some((q) => q.kind.startsWith('personal_')) ? 'pending' : 'saved',
        detail: queue.some((q) => q.kind.startsWith('personal_'))
          ? 'Pending Personal Code sync'
          : 'Personal Code synced',
        lastSyncedAt: Date.now(),
        lastError: null,
        missingMigration: false,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sync Personal Code';
      setCloudError(msg);
      if (isNetworkSyncError(error)) {
        reportDomainSync('rules', {
          status: 'offline',
          detail: 'Offline — Personal Code queued locally',
          lastError: msg,
        });
      } else {
        reportDomainSync('rules', {
          status: 'error',
          detail: msg,
          lastError: msg,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [userId, cloudConfigured, flushQueue, commitState]);

  // Initial load & account change reset
  useEffect(() => {
    void loadFromCloud();
  }, [loadFromCloud]);

  // Global retry event, online reconnection & tab visibility recovery
  useEffect(() => {
    if (!userId || !cloudConfigured || typeof window === 'undefined') return;
    const onRetry = () => {
      missingRulesSchemaUserId = null;
      void flushQueue(true).then(() => loadFromCloud());
    };
    const onOnline = () => {
      void flushQueue(true).then(() => loadFromCloud());
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadFromCloud();
      }
    };
    window.addEventListener(SYNC_RETRY_REQUEST_EVENT, onRetry);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener(SYNC_RETRY_REQUEST_EVENT, onRetry);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [userId, cloudConfigured, flushQueue, loadFromCloud]);

  // Supabase Realtime cross-device updates
  useEffect(() => {
    if (!userId || !cloudConfigured || missingMigration) return;
    const channel = supabase
      .channel(`personal-code-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'personal_elements', filter: `user_id=eq.${userId}` },
        () => {
          void loadFromCloud();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'personal_rules', filter: `user_id=eq.${userId}` },
        () => {
          void loadFromCloud();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'personal_rule_completions', filter: `user_id=eq.${userId}` },
        () => {
          void loadFromCloud();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, cloudConfigured, missingMigration, loadFromCloud]);

  const updateElement = useCallback(
    async (
      elementId: string,
      patch: { name?: string; icon?: string; accentColor?: string },
    ): Promise<RulesMutationResult<PersonalElement>> => {
      if (!userId) return { ok: false, error: 'Sign in required.', synced: false };
      const normalized = normalizeElementPatch(patch);
      if (!normalized.ok) return { ok: false, error: normalized.error, synced: false };

      const existing = elementsRef.current.find((el) => el.id === elementId);
      if (!existing) return { ok: false, error: 'Element not found.', synced: false };

      const updated: PersonalElement = {
        ...existing,
        ...normalized.value,
        updatedAt: Date.now(),
      };
      const nextElements = elementsRef.current.map((el) => (el.id === elementId ? updated : el));
      commitState({ elements: nextElements });

      if (!cloudConfigured) {
        return { ok: true, synced: false, data: updated };
      }

      if (missingRulesSchemaUserId === userId) {
        enqueueSyncOp(userId, {
          kind: 'personal_element',
          entityId: updated.elementKey,
          op: 'update',
          payload: { name: updated.name, icon: updated.icon, accentColor: updated.accentColor },
        });
        return { ok: true, synced: false, missingMigration: true, data: updated };
      }

      const { error } = await supabase
        .from('personal_elements')
        .update({
          name: updated.name,
          icon: updated.icon,
          accent_color: updated.accentColor,
        })
        .eq('user_id', userId)
        .eq('element_key', updated.elementKey);

      if (error) {
        enqueueSyncOp(userId, {
          kind: 'personal_element',
          entityId: updated.elementKey,
          op: 'update',
          payload: { name: updated.name, icon: updated.icon, accentColor: updated.accentColor },
        });
        if (isMissingRulesSchema(error)) {
          missingRulesSchemaUserId = userId;
          setMissingMigration(true);
          reportDomainSync('rules', { status: 'error', missingMigration: true, detail: 'Migration required' });
          return { ok: true, synced: false, missingMigration: true, data: updated };
        }
        reportDomainSync('rules', { status: isNetworkSyncError(error) ? 'offline' : 'pending', lastError: error.message });
        return { ok: true, synced: false, error: error.message, data: updated };
      }

      reportDomainSync('rules', { status: 'saved', lastSyncedAt: Date.now(), lastError: null, missingMigration: false });
      return { ok: true, synced: true, data: updated };
    },
    [userId, cloudConfigured, commitState],
  );

  const createRule = useCallback(
    async (input: {
      title: string;
      description?: string;
      elementId: string;
    }): Promise<RulesMutationResult<PersonalRule>> => {
      if (!userId) return { ok: false, error: 'Sign in required.', synced: false };
      const validIds = new Set(elementsRef.current.map((e) => e.id));
      const normalized = normalizeRuleInput(input, validIds);
      if (!normalized.ok) return { ok: false, error: normalized.error, synced: false };

      const now = Date.now();
      const newRule: PersonalRule = {
        id: createRulesUuid(),
        elementId: normalized.value.elementId,
        title: normalized.value.title,
        description: normalized.value.description,
        status: 'active',
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      commitState({ rules: [newRule, ...rulesRef.current] });

      if (!cloudConfigured) {
        return { ok: true, synced: false, data: newRule };
      }

      const payload = {
        id: newRule.id,
        elementId: newRule.elementId,
        title: newRule.title,
        description: newRule.description,
        status: newRule.status,
        archivedAt: null,
      };

      if (missingRulesSchemaUserId === userId) {
        enqueueSyncOp(userId, { kind: 'personal_rule', entityId: newRule.id, op: 'create', payload });
        return { ok: true, synced: false, missingMigration: true, data: newRule };
      }

      const { error } = await supabase.from('personal_rules').insert({
        id: newRule.id,
        user_id: userId,
        element_id: newRule.elementId,
        title: newRule.title,
        description: newRule.description,
        status: 'active',
      });

      if (error) {
        enqueueSyncOp(userId, { kind: 'personal_rule', entityId: newRule.id, op: 'create', payload });
        if (isMissingRulesSchema(error)) {
          missingRulesSchemaUserId = userId;
          setMissingMigration(true);
          reportDomainSync('rules', { status: 'error', missingMigration: true, detail: 'Migration required' });
          return { ok: true, synced: false, missingMigration: true, data: newRule };
        }
        reportDomainSync('rules', { status: isNetworkSyncError(error) ? 'offline' : 'pending', lastError: error.message });
        return { ok: true, synced: false, error: error.message, data: newRule };
      }

      reportDomainSync('rules', { status: 'saved', lastSyncedAt: Date.now(), lastError: null, missingMigration: false });
      return { ok: true, synced: true, data: newRule };
    },
    [userId, cloudConfigured, commitState],
  );

  const updateRule = useCallback(
    async (
      ruleId: string,
      patch: { title?: string; description?: string; elementId?: string },
    ): Promise<RulesMutationResult<PersonalRule>> => {
      if (!userId) return { ok: false, error: 'Sign in required.', synced: false };
      const existing = rulesRef.current.find((r) => r.id === ruleId);
      if (!existing) return { ok: false, error: 'Rule not found.', synced: false };

      const validIds = new Set(elementsRef.current.map((e) => e.id));
      const normalized = normalizeRuleInput(
        {
          title: patch.title ?? existing.title,
          description: patch.description ?? existing.description,
          elementId: patch.elementId ?? existing.elementId,
        },
        validIds,
      );
      if (!normalized.ok) return { ok: false, error: normalized.error, synced: false };

      const updated: PersonalRule = {
        ...existing,
        title: normalized.value.title,
        description: normalized.value.description,
        elementId: normalized.value.elementId,
        updatedAt: Date.now(),
      };
      // Changing elementId updates ONLY future completions; completionsRef history is NEVER rewritten!
      commitState({ rules: rulesRef.current.map((r) => (r.id === ruleId ? updated : r)) });

      if (!cloudConfigured) return { ok: true, synced: false, data: updated };

      const payload = {
        id: updated.id,
        elementId: updated.elementId,
        title: updated.title,
        description: updated.description,
        status: updated.status,
        archivedAt: updated.archivedAt,
      };

      if (missingRulesSchemaUserId === userId) {
        enqueueSyncOp(userId, { kind: 'personal_rule', entityId: updated.id, op: 'update', payload });
        return { ok: true, synced: false, missingMigration: true, data: updated };
      }

      const { error } = await supabase
        .from('personal_rules')
        .update({
          element_id: updated.elementId,
          title: updated.title,
          description: updated.description,
        })
        .eq('id', updated.id)
        .eq('user_id', userId);

      if (error) {
        enqueueSyncOp(userId, { kind: 'personal_rule', entityId: updated.id, op: 'update', payload });
        if (isMissingRulesSchema(error)) {
          missingRulesSchemaUserId = userId;
          setMissingMigration(true);
          return { ok: true, synced: false, missingMigration: true, data: updated };
        }
        return { ok: true, synced: false, error: error.message, data: updated };
      }

      reportDomainSync('rules', { status: 'saved', lastSyncedAt: Date.now(), lastError: null, missingMigration: false });
      return { ok: true, synced: true, data: updated };
    },
    [userId, cloudConfigured, commitState],
  );

  const setRuleStatus = useCallback(
    async (
      ruleId: string,
      status: 'active' | 'archived',
    ): Promise<RulesMutationResult<PersonalRule>> => {
      if (!userId) return { ok: false, error: 'Sign in required.', synced: false };
      const existing = rulesRef.current.find((r) => r.id === ruleId);
      if (!existing) return { ok: false, error: 'Rule not found.', synced: false };

      const now = Date.now();
      const updated: PersonalRule = {
        ...existing,
        status,
        archivedAt: status === 'archived' ? now : null,
        updatedAt: now,
      };
      commitState({ rules: rulesRef.current.map((r) => (r.id === ruleId ? updated : r)) });

      if (!cloudConfigured) return { ok: true, synced: false, data: updated };

      const payload = {
        id: updated.id,
        elementId: updated.elementId,
        title: updated.title,
        description: updated.description,
        status: updated.status,
        archivedAt: updated.archivedAt,
      };

      if (missingRulesSchemaUserId === userId) {
        enqueueSyncOp(userId, { kind: 'personal_rule', entityId: updated.id, op: 'update', payload });
        return { ok: true, synced: false, missingMigration: true, data: updated };
      }

      const { error } = await supabase
        .from('personal_rules')
        .update({
          status: updated.status,
          archived_at: updated.archivedAt ? new Date(updated.archivedAt).toISOString() : null,
        })
        .eq('id', updated.id)
        .eq('user_id', userId);

      if (error) {
        enqueueSyncOp(userId, { kind: 'personal_rule', entityId: updated.id, op: 'update', payload });
        if (isMissingRulesSchema(error)) {
          missingRulesSchemaUserId = userId;
          setMissingMigration(true);
          return { ok: true, synced: false, missingMigration: true, data: updated };
        }
        return { ok: true, synced: false, error: error.message, data: updated };
      }

      reportDomainSync('rules', { status: 'saved', lastSyncedAt: Date.now(), lastError: null, missingMigration: false });
      return { ok: true, synced: true, data: updated };
    },
    [userId, cloudConfigured, commitState],
  );

  const recordCompletion = useCallback(
    async (
      ruleId: string,
      explicitIdempotencyKey?: string,
    ): Promise<RulesMutationResult<{ completion: PersonalRuleCompletion; alreadyRecorded: boolean }>> => {
      if (!userId) return { ok: false, error: 'Sign in required.', synced: false };
      const rule = rulesRef.current.find((r) => r.id === ruleId);
      if (!rule) return { ok: false, error: 'Rule not found.', synced: false };

      const idempotencyKey = explicitIdempotencyKey ?? createCompletionIdempotencyKey();
      if (inFlightKeysRef.current.has(idempotencyKey)) {
        return { ok: false, error: 'Completion is already being recorded.', synced: false };
      }
      inFlightKeysRef.current.add(idempotencyKey);

      try {
        const applied = applyLocalRuleCompletion({
          rule,
          completions: completionsRef.current,
          idempotencyKey,
        });
        if (!applied.ok) return { ok: false, error: applied.error, synced: false };

        if (applied.alreadyRecorded) {
          return {
            ok: true,
            synced: true,
            data: { completion: applied.completion, alreadyRecorded: true },
          };
        }

        // Optimistically update UI immediately (+1 point)
        commitState({ completions: applied.completions });

        if (!cloudConfigured) {
          emitShadowAchievement({
            userId,
            eventType: 'rule_completed',
            sourceModule: 'rules',
            recordId: applied.completion.id,
            title: rule.title,
            completedAt: applied.completion.completedAt,
            deliveryStatus: 'local',
            idempotencyKey: `${userId}:rule_completed:${idempotencyKey}`,
          });
          const activeCount = applied.completions.filter((c) => !c.reversedAt).length;
          if (RULE_MILESTONES.has(activeCount)) {
            emitShadowAchievement({
              userId,
              eventType: 'rule_milestone',
              sourceModule: 'rules',
              recordId: String(activeCount),
              title: `${activeCount} Rules Upheld`,
              deliveryStatus: 'local',
              idempotencyKey: `${userId}:rule_milestone:${activeCount}`,
              metadata: { count: activeCount },
            });
          }
          return {
            ok: true,
            synced: false,
            data: { completion: applied.completion, alreadyRecorded: false },
          };
        }

        const queuePayload = {
          ruleId: rule.id,
          idempotencyKey,
          completedAt: applied.completion.completedAt,
        };

        if (missingRulesSchemaUserId === userId) {
          enqueueSyncOp(userId, {
            kind: 'personal_rule_completion',
            entityId: idempotencyKey,
            op: 'create',
            payload: queuePayload,
          });
          return {
            ok: true,
            synced: false,
            missingMigration: true,
            data: { completion: applied.completion, alreadyRecorded: false },
          };
        }

        const { data, error } = await supabase.rpc('record_personal_rule_completion', {
          p_rule_id: rule.id,
          p_idempotency_key: idempotencyKey,
          p_completed_at: new Date(applied.completion.completedAt).toISOString(),
        });

        if (error) {
          enqueueSyncOp(userId, {
            kind: 'personal_rule_completion',
            entityId: idempotencyKey,
            op: 'create',
            payload: queuePayload,
          });
          if (isMissingRulesSchema(error)) {
            missingRulesSchemaUserId = userId;
            setMissingMigration(true);
            reportDomainSync('rules', { status: 'error', missingMigration: true, detail: 'Migration required' });
            return {
              ok: true,
              synced: false,
              missingMigration: true,
              data: { completion: applied.completion, alreadyRecorded: false },
            };
          }
          reportDomainSync('rules', {
            status: isNetworkSyncError(error) ? 'offline' : 'pending',
            lastError: error.message,
          });
          return {
            ok: true,
            synced: false,
            error: error.message,
            data: { completion: applied.completion, alreadyRecorded: false },
          };
        }

        const rpcResult = data as { completion?: CloudCompletionRow; already_recorded?: boolean } | null;
        if (rpcResult?.completion) {
          const serverRow = mapCompletionRow(rpcResult.completion);
          const replaced = completionsRef.current.map((c) =>
            c.idempotencyKey === idempotencyKey ? serverRow : c,
          );
          commitState({ completions: replaced });
          reportDomainSync('rules', { status: 'saved', lastSyncedAt: Date.now(), lastError: null, missingMigration: false });
          if (!rpcResult.already_recorded) {
            emitShadowAchievement({
              userId,
              eventType: 'rule_completed',
              sourceModule: 'rules',
              recordId: serverRow.id,
              title: rule.title,
              completedAt: serverRow.completedAt,
              deliveryStatus: 'confirmed',
              idempotencyKey: `${userId}:rule_completed:${idempotencyKey}`,
            });
            const activeCount = replaced.filter((c) => !c.reversedAt).length;
            if (RULE_MILESTONES.has(activeCount)) {
              emitShadowAchievement({
                userId,
                eventType: 'rule_milestone',
                sourceModule: 'rules',
                recordId: String(activeCount),
                title: `${activeCount} Rules Upheld`,
                deliveryStatus: 'confirmed',
                idempotencyKey: `${userId}:rule_milestone:${activeCount}`,
                metadata: { count: activeCount },
              });
            }
          }
          return {
            ok: true,
            synced: true,
            data: { completion: serverRow, alreadyRecorded: Boolean(rpcResult.already_recorded) },
          };
        }

        reportDomainSync('rules', { status: 'saved', lastSyncedAt: Date.now(), lastError: null, missingMigration: false });
        emitShadowAchievement({
          userId,
          eventType: 'rule_completed',
          sourceModule: 'rules',
          recordId: applied.completion.id,
          title: rule.title,
          completedAt: applied.completion.completedAt,
          deliveryStatus: 'confirmed',
          idempotencyKey: `${userId}:rule_completed:${idempotencyKey}`,
        });
        return {
          ok: true,
          synced: true,
          data: { completion: applied.completion, alreadyRecorded: false },
        };
      } finally {
        inFlightKeysRef.current.delete(idempotencyKey);
      }
    },
    [userId, cloudConfigured, commitState],
  );

  const reverseCompletion = useCallback(
    async (
      completionId: string,
      reason?: string,
    ): Promise<RulesMutationResult<{ completion: PersonalRuleCompletion; alreadyReversed: boolean }>> => {
      if (!userId) return { ok: false, error: 'Sign in required.', synced: false };
      const reversalKey = createReversalIdempotencyKey();
      const applied = applyLocalCompletionReversal({
        completions: completionsRef.current,
        completionId,
        reason,
        reversalIdempotencyKey: reversalKey,
      });
      if (!applied.ok) return { ok: false, error: applied.error, synced: false };
      if (applied.alreadyReversed) {
        return {
          ok: true,
          synced: true,
          data: { completion: applied.completion, alreadyReversed: true },
        };
      }

      commitState({ completions: applied.completions });

      if (!cloudConfigured) {
        return {
          ok: true,
          synced: false,
          data: { completion: applied.completion, alreadyReversed: false },
        };
      }

      const queuePayload = {
        completionId,
        reason: applied.completion.reversalReason,
        reversalIdempotencyKey: reversalKey,
      };

      if (missingRulesSchemaUserId === userId) {
        enqueueSyncOp(userId, {
          kind: 'personal_rule_reversal',
          entityId: completionId,
          op: 'update',
          payload: queuePayload,
        });
        return {
          ok: true,
          synced: false,
          missingMigration: true,
          data: { completion: applied.completion, alreadyReversed: false },
        };
      }

      const { data, error } = await supabase.rpc('reverse_personal_rule_completion', {
        p_completion_id: completionId,
        p_reason: applied.completion.reversalReason,
        p_idempotency_key: reversalKey,
      });

      if (error) {
        enqueueSyncOp(userId, {
          kind: 'personal_rule_reversal',
          entityId: completionId,
          op: 'update',
          payload: queuePayload,
        });
        if (isMissingRulesSchema(error)) {
          missingRulesSchemaUserId = userId;
          setMissingMigration(true);
          return {
            ok: true,
            synced: false,
            missingMigration: true,
            data: { completion: applied.completion, alreadyReversed: false },
          };
        }
        return {
          ok: true,
          synced: false,
          error: error.message,
          data: { completion: applied.completion, alreadyReversed: false },
        };
      }

      const rpcResult = data as { completion?: CloudCompletionRow; already_reversed?: boolean } | null;
      if (rpcResult?.completion) {
        const serverRow = mapCompletionRow(rpcResult.completion);
        commitState({
          completions: completionsRef.current.map((c) => (c.id === completionId ? serverRow : c)),
        });
      }

      reportDomainSync('rules', { status: 'saved', lastSyncedAt: Date.now(), lastError: null, missingMigration: false });
      return {
        ok: true,
        synced: true,
        data: { completion: applied.completion, alreadyReversed: false },
      };
    },
    [userId, cloudConfigured, commitState],
  );

  const summary = useMemo(
    () => computePersonalCodeSummary({ elements, rules, completions }),
    [elements, rules, completions],
  );

  const pendingCount = useMemo(() => {
    if (!userId) return 0;
    return readSyncQueue(userId).filter(
      (op) =>
        op.kind === 'personal_element' ||
        op.kind === 'personal_rule' ||
        op.kind === 'personal_rule_completion' ||
        op.kind === 'personal_rule_reversal',
    ).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, elements, rules, completions, syncing]);

  return {
    elements,
    rules,
    completions,
    summary,
    loading,
    syncing,
    cloudError,
    missingMigration,
    cloudConfigured,
    pendingCount,
    refresh: loadFromCloud,
    updateElement,
    createRule,
    updateRule,
    setRuleStatus,
    recordCompletion,
    reverseCompletion,
  };
}
