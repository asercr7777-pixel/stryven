import { APP_VERSION } from './version';

export type BackupSource = 'cloud-reconciled' | 'local-offline';

export interface StryvenExportPayload {
  schemaVersion: 2;
  appVersion: string;
  exportedAt: string;
  source: BackupSource;
  pendingQueueCount: number;
  account: {
    email: string | null;
  };
  progression: Record<string, unknown>;
  training: {
    plan: unknown | null;
    sessions: unknown[];
  };
  personalCode: {
    elements: unknown[];
    rules: unknown[];
    completions: unknown[];
  };
  study: {
    subjects: unknown[];
    tasks: unknown[];
    revisions: unknown[];
    sessions: unknown[];
  };
}

export interface NormalizedBackup {
  schemaVersion: 1 | 2;
  appVersion: string;
  exportedAt: string | null;
  source: BackupSource;
  email: string | null;
  personalCode: {
    elements: Array<Record<string, unknown>>;
    rules: Array<Record<string, unknown>>;
    completions: Array<Record<string, unknown>>;
  };
  study: {
    subjects: Array<Record<string, unknown>>;
    tasks: Array<Record<string, unknown>>;
    revisions: Array<Record<string, unknown>>;
    sessions: Array<Record<string, unknown>>;
  };
  training: {
    sessions: Array<Record<string, unknown>>;
  };
  hasProgressionSnapshot: boolean;
}

export interface RestorePreviewSummary {
  schemaVersion: 1 | 2;
  appVersion: string;
  exportedAt: string | null;
  backupEmail: string | null;
  accountMismatch: boolean;
  elementsToUpdate: Array<{
    elementKey: string;
    name: string;
    icon: string;
    accentColor: string;
  }>;
  rulesToCreate: Array<{
    id: string | null;
    elementKey: string;
    elementId: string | null;
    title: string;
    description: string;
    status: 'active' | 'archived';
  }>;
  duplicateRuleCount: number;
  completionRecordCount: number;
  studyRecordCount: number;
  trainingSessionCount: number;
  hasProgressionSnapshot: boolean;
  skippedAuthoritativeDomains: string[];
}

const SENSITIVE_KEY_EXACT = new Set([
  'access_token',
  'refresh_token',
  'id_token',
  'password',
  'passwd',
  'pwd',
  'secret',
  'client_secret',
  'service_role',
  'service_role_key',
  'apikey',
  'api_key',
  'authorization',
  'cookie',
  'set-cookie',
  'session',
  'private_key',
  'jwt',
  'token',
  'bearer',
  'supabase_service_role_key',
]);

function isSensitiveKey(key: string): boolean {
  const lower = key.trim().toLowerCase();
  if (SENSITIVE_KEY_EXACT.has(lower)) return true;
  if (lower.endsWith('_token') || lower.endsWith('_secret') || lower.endsWith('_password')) return true;
  if (lower.includes('service_role') || lower.includes('private_key')) return true;
  return false;
}

export function redactSensitiveData<T>(value: T, seen = new WeakSet<object>()): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (seen.has(value as object)) {
    return undefined as unknown as T;
  }
  seen.add(value as object);

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, seen)) as unknown as T;
  }

  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (isSensitiveKey(key)) continue;
    const cleaned = redactSensitiveData(entry, seen);
    if (cleaned !== undefined) {
      out[key] = cleaned;
    }
  }
  return out as T;
}

function asRecordArray(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && !Array.isArray(item)));
}

export function buildStryvenExportPayload(params: {
  email: string | null;
  state: Record<string, unknown>;
  source?: BackupSource;
  pendingQueueCount?: number;
  training?: {
    plan?: unknown | null;
    sessions?: unknown[];
  } | null;
  personalCode?: {
    elements?: unknown[];
    rules?: unknown[];
    completions?: unknown[];
  } | null;
  study?: {
    subjects?: unknown[];
    tasks?: unknown[];
    revisions?: unknown[];
    sessions?: unknown[];
  } | null;
  now?: Date;
}): StryvenExportPayload {
  const safeState = redactSensitiveData(params.state ?? {});
  const safePersonalCode = {
    elements: redactSensitiveData(Array.isArray(params.personalCode?.elements) ? params.personalCode.elements : []),
    rules: redactSensitiveData(Array.isArray(params.personalCode?.rules) ? params.personalCode.rules : []),
    completions: redactSensitiveData(Array.isArray(params.personalCode?.completions) ? params.personalCode.completions : []),
  };
  const safeStudy = {
    subjects: redactSensitiveData(Array.isArray(params.study?.subjects) ? params.study.subjects : []),
    tasks: redactSensitiveData(Array.isArray(params.study?.tasks) ? params.study.tasks : []),
    revisions: redactSensitiveData(Array.isArray(params.study?.revisions) ? params.study.revisions : []),
    sessions: redactSensitiveData(Array.isArray(params.study?.sessions) ? params.study.sessions : []),
  };
  const safeTraining = {
    plan: params.training?.plan ? redactSensitiveData(params.training.plan) : null,
    sessions: redactSensitiveData(Array.isArray(params.training?.sessions) ? params.training.sessions : []),
  };

  return {
    schemaVersion: 2,
    appVersion: APP_VERSION,
    exportedAt: (params.now ?? new Date()).toISOString(),
    source: params.source ?? 'local-offline',
    pendingQueueCount: Math.max(0, Math.floor(params.pendingQueueCount ?? 0)),
    account: {
      email: params.email ?? null,
    },
    progression: safeState,
    training: safeTraining,
    personalCode: safePersonalCode,
    study: safeStudy,
  };
}

export function buildExportFilename(now = new Date()): string {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  return `stryven-backup-${yyyy}-${mm}-${dd}.json`;
}

export function validateStryvenBackup(
  rawText: string,
): { ok: true; backup: NormalizedBackup } | { ok: false; error: string } {
  if (!rawText || typeof rawText !== 'string') {
    return { ok: false, error: 'Selected file is empty.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }
  const obj = parsed as Record<string, unknown>;
  const ver = Number(obj.schemaVersion);
  if (ver !== 1 && ver !== 2) {
    return { ok: false, error: 'Unsupported backup schema version. Expected STRYVEN backup v1 or v2.' };
  }

  const account = obj.account && typeof obj.account === 'object' ? (obj.account as Record<string, unknown>) : null;
  const personalCode =
    obj.personalCode && typeof obj.personalCode === 'object' ? (obj.personalCode as Record<string, unknown>) : {};
  const study = obj.study && typeof obj.study === 'object' ? (obj.study as Record<string, unknown>) : {};
  const training = obj.training && typeof obj.training === 'object' ? (obj.training as Record<string, unknown>) : {};

  return {
    ok: true,
    backup: {
      schemaVersion: ver as 1 | 2,
      appVersion: typeof obj.appVersion === 'string' ? obj.appVersion.slice(0, 32) : 'unknown',
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : null,
      source: obj.source === 'cloud-reconciled' ? 'cloud-reconciled' : 'local-offline',
      email: typeof account?.email === 'string' ? account.email : null,
      personalCode: {
        elements: asRecordArray(personalCode.elements).slice(0, 7),
        rules: asRecordArray(personalCode.rules).slice(0, 500),
        completions: asRecordArray(personalCode.completions).slice(0, 5000),
      },
      study: {
        subjects: asRecordArray(study.subjects).slice(0, 200),
        tasks: asRecordArray(study.tasks).slice(0, 1000),
        revisions: asRecordArray(study.revisions).slice(0, 1000),
        sessions: asRecordArray(study.sessions).slice(0, 5000),
      },
      training: {
        sessions: asRecordArray(training.sessions).slice(0, 5000),
      },
      hasProgressionSnapshot: Boolean(obj.progression && typeof obj.progression === 'object' && !Array.isArray(obj.progression)),
    },
  };
}

const VALID_HEX = /^#[0-9A-Fa-f]{6}$/;
const VALID_ELEMENT_KEY = /^element_0[1-7]$/;

export function buildRestorePreview(params: {
  backup: NormalizedBackup;
  currentEmail: string | null;
  existingElements: Array<{ id: string; elementKey: string; name: string; icon: string; accentColor: string }>;
  existingRules: Array<{ id: string; title: string }>;
}): RestorePreviewSummary {
  const { backup, currentEmail, existingElements, existingRules } = params;
  const accountMismatch = Boolean(
    backup.email && currentEmail && backup.email.trim().toLowerCase() !== currentEmail.trim().toLowerCase(),
  );

  // Map backup element IDs to canonical element_01..element_07 keys
  const backupElementIdToKey = new Map<string, string>();
  const elementsToUpdate: RestorePreviewSummary['elementsToUpdate'] = [];
  const existingByKey = new Map(existingElements.map((el) => [el.elementKey, el]));

  for (const rawEl of backup.personalCode.elements) {
    const rawKey = String(rawEl.elementKey ?? rawEl.element_key ?? '').trim();
    const rawId = typeof rawEl.id === 'string' ? rawEl.id : '';
    if (!VALID_ELEMENT_KEY.test(rawKey)) continue;
    if (rawId) backupElementIdToKey.set(rawId, rawKey);

    const rawName = String(rawEl.name ?? '').trim().slice(0, 40);
    const rawIcon = String(rawEl.icon ?? 'compass').trim().slice(0, 32);
    const rawColor = String(rawEl.accentColor ?? rawEl.accent_color ?? '#8B5CF6').trim();
    const safeColor = VALID_HEX.test(rawColor) ? rawColor : '#8B5CF6';
    const current = existingByKey.get(rawKey);
    if (rawName && (!current || current.name !== rawName || current.icon !== rawIcon || current.accentColor.toLowerCase() !== safeColor.toLowerCase())) {
      elementsToUpdate.push({
        elementKey: rawKey,
        name: rawName,
        icon: rawIcon || 'compass',
        accentColor: safeColor,
      });
    }
  }

  const existingRuleIds = new Set(existingRules.map((r) => r.id));
  const existingRuleTitles = new Set(existingRules.map((r) => r.title.trim().toLowerCase()));
  const seenTitlesInBackup = new Set<string>();

  const rulesToCreate: RestorePreviewSummary['rulesToCreate'] = [];
  let duplicateRuleCount = 0;

  for (const rawRule of backup.personalCode.rules) {
    const title = String(rawRule.title ?? '').trim().slice(0, 120);
    if (!title) continue;
    const titleKey = title.toLowerCase();
    const id = typeof rawRule.id === 'string' && rawRule.id.trim() ? rawRule.id.trim() : null;

    if ((id && existingRuleIds.has(id)) || existingRuleTitles.has(titleKey) || seenTitlesInBackup.has(titleKey)) {
      duplicateRuleCount += 1;
      continue;
    }
    seenTitlesInBackup.add(titleKey);

    const rawElementId = String(rawRule.elementId ?? rawRule.element_id ?? '').trim();
    const mappedKey = backupElementIdToKey.get(rawElementId) ?? (VALID_ELEMENT_KEY.test(rawElementId) ? rawElementId : 'element_01');
    const matchedCurrentEl = existingByKey.get(mappedKey) ?? existingElements[0] ?? null;
    rulesToCreate.push({
      id,
      elementKey: mappedKey,
      elementId: matchedCurrentEl?.id ?? null,
      title,
      description: String(rawRule.description ?? '').trim().slice(0, 1000),
      status: rawRule.status === 'archived' ? 'archived' : 'active',
    });
  }

  return {
    schemaVersion: backup.schemaVersion,
    appVersion: backup.appVersion,
    exportedAt: backup.exportedAt,
    backupEmail: backup.email,
    accountMismatch,
    elementsToUpdate,
    rulesToCreate,
    duplicateRuleCount,
    completionRecordCount: backup.personalCode.completions.length,
    studyRecordCount:
      backup.study.subjects.length + backup.study.tasks.length + backup.study.revisions.length + backup.study.sessions.length,
    trainingSessionCount: backup.training.sessions.length,
    hasProgressionSnapshot: backup.hasProgressionSnapshot,
    skippedAuthoritativeDomains: ['XP & Level', 'Hunter Rank', 'Streaks & Shields', 'Leaderboard Standings'],
  };
}
