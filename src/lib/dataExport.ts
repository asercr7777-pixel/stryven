import { APP_VERSION } from './version';

export interface StryvenExportPayload {
  schemaVersion: 1;
  appVersion: string;
  exportedAt: string;
  account: {
    email: string | null;
  };
  progression: Record<string, unknown>;
  personalCode: {
    elements: unknown[];
    rules: unknown[];
    completions: unknown[];
  };
  study: {
    subjects: unknown[];
    tasks: unknown[];
    revisions: unknown[];
  };
}

export function buildStryvenExportPayload(params: {
  email: string | null;
  state: Record<string, unknown>;
  personalCode?: {
    elements?: unknown[];
    rules?: unknown[];
    completions?: unknown[];
  } | null;
  study?: {
    subjects?: unknown[];
    tasks?: unknown[];
    revisions?: unknown[];
  } | null;
  now?: Date;
}): StryvenExportPayload {
  const safeState: Record<string, unknown> = {};
  const blockedKeys = new Set(['access_token', 'refresh_token', 'password', 'session']);

  for (const [key, value] of Object.entries(params.state)) {
    if (blockedKeys.has(key.toLowerCase())) continue;
    safeState[key] = value;
  }

  return {
    schemaVersion: 1,
    appVersion: APP_VERSION,
    exportedAt: (params.now ?? new Date()).toISOString(),
    account: {
      email: params.email ?? null,
    },
    progression: safeState,
    personalCode: {
      elements: Array.isArray(params.personalCode?.elements) ? params.personalCode.elements : [],
      rules: Array.isArray(params.personalCode?.rules) ? params.personalCode.rules : [],
      completions: Array.isArray(params.personalCode?.completions) ? params.personalCode.completions : [],
    },
    study: {
      subjects: Array.isArray(params.study?.subjects) ? params.study.subjects : [],
      tasks: Array.isArray(params.study?.tasks) ? params.study.tasks : [],
      revisions: Array.isArray(params.study?.revisions) ? params.study.revisions : [],
    },
  };
}

export function buildExportFilename(now = new Date()): string {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  return `stryven-backup-${yyyy}-${mm}-${dd}.json`;
}
