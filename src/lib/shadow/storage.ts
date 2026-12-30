import type {
  ShadowChatMessage,
  ShadowDeviceSubscription,
  ShadowMemoryItem,
  ShadowPreferences,
  ShadowReaction,
} from './types';
import { createDefaultShadowPreferences } from './personality';
import { SHADOW_PROCESSED_EVENT_LIMIT, SHADOW_TIMELINE_LIMIT } from './events';

const PREFS_KEY_PREFIX = 'stryven-shadow-prefs-v1';
const MESSAGES_KEY_PREFIX = 'stryven-shadow-messages-v1';
const MEMORIES_KEY_PREFIX = 'stryven-shadow-memories-v1';
const REACTIONS_KEY_PREFIX = 'stryven-shadow-reactions-v1';
const PROCESSED_KEY_PREFIX = 'stryven-shadow-processed-events-v1';
const DEVICES_KEY_PREFIX = 'stryven-shadow-devices-v1';
const SYNC_QUEUE_KEY_PREFIX = 'stryven-shadow-sync-queue-v1';
const CONV_ID_KEY_PREFIX = 'stryven-shadow-conv-id-v1';

const MAX_MESSAGES = 120;

function scoped(prefix: string, userId: string): string {
  return `${prefix}:${userId}`;
}

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadShadowPreferences(userId: string | null): ShadowPreferences {
  const defaults = createDefaultShadowPreferences();
  if (!userId) return defaults;
  const raw = safeReadJson<Partial<ShadowPreferences> | null>(scoped(PREFS_KEY_PREFIX, userId), null);
  if (!raw || typeof raw !== 'object') return defaults;
  return {
    ...defaults,
    ...raw,
    voice: { ...defaults.voice, ...(raw.voice ?? {}) },
    reactions: { ...defaults.reactions, ...(raw.reactions ?? {}) },
    notifications: {
      ...defaults.notifications,
      ...(raw.notifications ?? {}),
      categories: { ...defaults.notifications.categories, ...(raw.notifications?.categories ?? {}) },
      quietHours: { ...defaults.notifications.quietHours, ...(raw.notifications?.quietHours ?? {}) },
    },
    proactive: { ...defaults.proactive, ...(raw.proactive ?? {}) },
  };
}

export function saveShadowPreferences(userId: string | null, prefs: ShadowPreferences): boolean {
  if (!userId) return false;
  return safeWriteJson(scoped(PREFS_KEY_PREFIX, userId), prefs);
}

export function loadShadowMessages(userId: string | null): ShadowChatMessage[] {
  if (!userId) return [];
  const rows = safeReadJson<ShadowChatMessage[]>(scoped(MESSAGES_KEY_PREFIX, userId), []);
  if (!Array.isArray(rows)) return [];
  return rows.filter((m) => m && m.userId === userId && typeof m.text === 'string').slice(-MAX_MESSAGES);
}

export function saveShadowMessages(userId: string | null, messages: ReadonlyArray<ShadowChatMessage>): boolean {
  if (!userId) return false;
  return safeWriteJson(
    scoped(MESSAGES_KEY_PREFIX, userId),
    messages.filter((m) => m.userId === userId).slice(-MAX_MESSAGES),
  );
}

export function loadShadowMemories(userId: string | null): ShadowMemoryItem[] {
  if (!userId) return [];
  const rows = safeReadJson<ShadowMemoryItem[]>(scoped(MEMORIES_KEY_PREFIX, userId), []);
  if (!Array.isArray(rows)) return [];
  return rows.filter((m) => m && m.userId === userId && typeof m.content === 'string');
}

export function saveShadowMemories(userId: string | null, memories: ReadonlyArray<ShadowMemoryItem>): boolean {
  if (!userId) return false;
  return safeWriteJson(
    scoped(MEMORIES_KEY_PREFIX, userId),
    memories.filter((m) => m.userId === userId),
  );
}

export function loadShadowReactions(userId: string | null): ShadowReaction[] {
  if (!userId) return [];
  const rows = safeReadJson<ShadowReaction[]>(scoped(REACTIONS_KEY_PREFIX, userId), []);
  if (!Array.isArray(rows)) return [];
  return rows.filter((r) => r && r.userId === userId).slice(0, SHADOW_TIMELINE_LIMIT);
}

export function saveShadowReactions(userId: string | null, reactions: ReadonlyArray<ShadowReaction>): boolean {
  if (!userId) return false;
  return safeWriteJson(
    scoped(REACTIONS_KEY_PREFIX, userId),
    reactions.filter((r) => r.userId === userId).slice(0, SHADOW_TIMELINE_LIMIT),
  );
}

export function loadProcessedEventKeys(userId: string | null): string[] {
  if (!userId) return [];
  const rows = safeReadJson<string[]>(scoped(PROCESSED_KEY_PREFIX, userId), []);
  return Array.isArray(rows) ? rows.filter((k) => typeof k === 'string').slice(-SHADOW_PROCESSED_EVENT_LIMIT) : [];
}

export function saveProcessedEventKeys(userId: string | null, keys: ReadonlyArray<string>): boolean {
  if (!userId) return false;
  return safeWriteJson(scoped(PROCESSED_KEY_PREFIX, userId), Array.from(new Set(keys)).slice(-SHADOW_PROCESSED_EVENT_LIMIT));
}

export function loadShadowDevices(userId: string | null): ShadowDeviceSubscription[] {
  if (!userId) return [];
  const rows = safeReadJson<ShadowDeviceSubscription[]>(scoped(DEVICES_KEY_PREFIX, userId), []);
  return Array.isArray(rows) ? rows.filter((d) => d && d.userId === userId) : [];
}

export function saveShadowDevices(userId: string | null, devices: ReadonlyArray<ShadowDeviceSubscription>): boolean {
  if (!userId) return false;
  return safeWriteJson(
    scoped(DEVICES_KEY_PREFIX, userId),
    devices.filter((d) => d.userId === userId).map((d) => ({ ...d, keys: undefined })),
  );
}

export function loadShadowSyncQueue(userId: string | null): unknown[] {
  if (!userId) return [];
  const rows = safeReadJson<unknown[]>(scoped(SYNC_QUEUE_KEY_PREFIX, userId), []);
  return Array.isArray(rows) ? rows : [];
}

export function saveShadowSyncQueue(userId: string | null, queue: ReadonlyArray<unknown>): boolean {
  if (!userId) return false;
  return safeWriteJson(scoped(SYNC_QUEUE_KEY_PREFIX, userId), queue);
}

export function loadShadowConversationId(userId: string | null): string | null {
  if (!userId || typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(scoped(CONV_ID_KEY_PREFIX, userId));
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function saveShadowConversationId(userId: string | null, conversationId: string | null): boolean {
  if (!userId || typeof window === 'undefined') return false;
  try {
    if (!conversationId) {
      window.localStorage.removeItem(scoped(CONV_ID_KEY_PREFIX, userId));
    } else {
      window.localStorage.setItem(scoped(CONV_ID_KEY_PREFIX, userId), conversationId);
    }
    return true;
  } catch {
    return false;
  }
}

export function clearAllShadowLocalData(userId: string | null): void {
  if (!userId || typeof window === 'undefined') return;
  for (const prefix of [
    PREFS_KEY_PREFIX,
    MESSAGES_KEY_PREFIX,
    MEMORIES_KEY_PREFIX,
    REACTIONS_KEY_PREFIX,
    PROCESSED_KEY_PREFIX,
    DEVICES_KEY_PREFIX,
    SYNC_QUEUE_KEY_PREFIX,
    CONV_ID_KEY_PREFIX,
  ]) {
    try {
      window.localStorage.removeItem(scoped(prefix, userId));
    } catch {
      /* ignore */
    }
  }
}

export function exportShadowDataPayload(params: {
  userId: string;
  prefs: ShadowPreferences;
  memories: ReadonlyArray<ShadowMemoryItem>;
  reactions: ReadonlyArray<ShadowReaction>;
  messages: ReadonlyArray<ShadowChatMessage>;
}) {
  const exportedAt = new Date().toISOString();
  return {
    schema: 'stryven-shadow-export-v1',
    schemaVersion: '1.1',
    exportedAt,
    exportTimestamp: exportedAt,
    preferences: params.prefs,
    memories: params.memories.filter((m) => m.userId === params.userId),
    achievementTimeline: params.reactions.filter((r) => r.userId === params.userId),
    conversations: params.messages.filter((m) => m.userId === params.userId),
  };
}
