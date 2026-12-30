import { sanitizeMemoryContent } from './memory';
import type {
  ShadowAchievementEvent,
  ShadowChatMessage,
  ShadowDeviceSubscription,
  ShadowMemoryItem,
  ShadowNotificationCategory,
  ShadowPreferences,
  ShadowReaction,
} from './types';

export type ShadowSyncState =
  | 'local_only'
  | 'not_configured'
  | 'auth_required'
  | 'offline'
  | 'syncing'
  | 'synced'
  | 'queued'
  | 'schema_missing'
  | 'error';

export function formatShadowSyncLabel(state: ShadowSyncState, isAr = false): string {
  switch (state) {
    case 'synced':
      return isAr ? 'متزامن' : 'Synced';
    case 'syncing':
      return isAr ? 'جارٍ المزامنة' : 'Syncing';
    case 'offline':
      return isAr ? 'غير متصل — التغييرات محفوظة محليًا' : 'Offline — Changes Saved Locally';
    case 'queued':
      return isAr ? 'بانتظار المزامنة' : 'Queued for Sync';
    case 'error':
      return isAr ? 'فشلت المزامنة' : 'Sync Failed';
    case 'auth_required':
      return isAr ? 'مطلوب تسجيل الدخول' : 'Authentication Required';
    case 'schema_missing':
      return isAr ? 'المخطط مفقود' : 'Schema Missing';
    case 'not_configured':
    case 'local_only':
    default:
      return isAr ? 'غير مهيأ' : 'Not Configured';
  }
}

export interface ShadowSyncStatus {
  state: ShadowSyncState;
  pendingCount: number;
  lastSyncedAt: number | null;
  detail: string;
}

export type ShadowSyncOpKind =
  | 'upsert_prefs'
  | 'upsert_message'
  | 'clear_messages'
  | 'upsert_memory'
  | 'delete_memory'
  | 'clear_memories'
  | 'upsert_event'
  | 'upsert_reaction';

export interface ShadowSyncOp {
  id: string;
  userId: string;
  kind: ShadowSyncOpKind;
  dedupeKey: string;
  payload: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  nextRetryAt: number;
  lastError?: string | null;
}

export const SHADOW_SYNC_MAX_QUEUE = 250;
export const SHADOW_SYNC_BASE_BACKOFF_MS = 2_000;
export const SHADOW_SYNC_MAX_BACKOFF_MS = 120_000;

export const COMMON_TIMEZONES: ReadonlyArray<string> = [
  'UTC',
  'Africa/Cairo',
  'Africa/Casablanca',
  'Africa/Johannesburg',
  'Africa/Lagos',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'America/Toronto',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Asia/Kuwait',
  'Asia/Amman',
  'Asia/Beirut',
  'Asia/Baghdad',
  'Asia/Istanbul',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Europe/Rome',
  'Europe/Amsterdam',
];

const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | null | undefined): boolean {
  return Boolean(value && UUID_V4_PATTERN.test(value.trim()));
}

export function generateShadowUuid(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function sanitizeQuietHoursTimezone(raw: string | null | undefined): string {
  const tz = (raw ?? '').trim();
  if (!tz || tz.length > 64 || !/^[A-Za-z0-9_/+.-]+$/.test(tz)) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

export function computeShadowBackoffMs(attempts: number): number {
  const exp = Math.min(8, Math.max(0, attempts));
  return Math.min(SHADOW_SYNC_MAX_BACKOFF_MS, SHADOW_SYNC_BASE_BACKOFF_MS * Math.pow(2, exp));
}

export function enqueueShadowSyncOp(
  queue: ReadonlyArray<ShadowSyncOp>,
  op: Omit<ShadowSyncOp, 'id' | 'createdAt' | 'attempts' | 'nextRetryAt'>,
  now = Date.now(),
): ShadowSyncOp[] {
  const scoped = queue.filter((item) => item.userId === op.userId);
  let filtered = scoped.filter((item) => item.dedupeKey !== op.dedupeKey);

  // Prevent stale queued upserts from resurrecting cleared or deleted records
  if (op.kind === 'clear_memories') {
    filtered = filtered.filter((item) => item.kind !== 'upsert_memory' && item.kind !== 'delete_memory');
  } else if (op.kind === 'delete_memory') {
    const targetId = typeof op.payload.memoryId === 'string' ? op.payload.memoryId : '';
    if (targetId) {
      filtered = filtered.filter((item) => {
        if (item.kind !== 'upsert_memory') return true;
        const mem = item.payload.memory as ShadowMemoryItem | undefined;
        return mem?.id !== targetId;
      });
    }
  } else if (op.kind === 'clear_messages') {
    filtered = filtered.filter((item) => item.kind !== 'upsert_message');
  }

  const next: ShadowSyncOp = {
    ...op,
    id: generateShadowUuid(),
    createdAt: now,
    attempts: 0,
    nextRetryAt: now,
    lastError: null,
  };
  return [...filtered, next].slice(-SHADOW_SYNC_MAX_QUEUE);
}

/**
 * Computes pending destructive sync guards so cloud hydration never resurrects
 * locally cleared or deleted memories/messages before the offline queue flushes.
 */
export function getPendingDestructiveGuards(
  queue: ReadonlyArray<ShadowSyncOp>,
  userId: string,
): {
  hasClearMemories: boolean;
  hasClearMessages: boolean;
  deletedMemoryIds: Set<string>;
} {
  let hasClearMemories = false;
  let hasClearMessages = false;
  const deletedMemoryIds = new Set<string>();
  for (const op of queue) {
    if (op.userId !== userId) continue;
    if (op.kind === 'clear_memories') hasClearMemories = true;
    if (op.kind === 'clear_messages') hasClearMessages = true;
    if (op.kind === 'delete_memory' && typeof op.payload.memoryId === 'string' && op.payload.memoryId) {
      deletedMemoryIds.add(op.payload.memoryId);
    }
  }
  return { hasClearMemories, hasClearMessages, deletedMemoryIds };
}

export function removeShadowSyncOp(queue: ReadonlyArray<ShadowSyncOp>, opId: string): ShadowSyncOp[] {
  return queue.filter((item) => item.id !== opId);
}

export function markShadowSyncOpFailed(
  queue: ReadonlyArray<ShadowSyncOp>,
  opId: string,
  errorMessage: string,
  now = Date.now(),
): ShadowSyncOp[] {
  return queue.map((item) => {
    if (item.id !== opId) return item;
    const attempts = item.attempts + 1;
    return {
      ...item,
      attempts,
      nextRetryAt: now + computeShadowBackoffMs(attempts),
      lastError: errorMessage.slice(0, 200),
    };
  });
}

export function isShadowSyncOpReady(op: ShadowSyncOp, now = Date.now()): boolean {
  return op.nextRetryAt <= now;
}

export function mergePreferencesLww(local: ShadowPreferences, remote: ShadowPreferences | null): ShadowPreferences {
  if (!remote) return local;
  return remote.updatedAt >= local.updatedAt ? remote : local;
}

export function mergeMemoriesByKey(
  userId: string,
  local: ReadonlyArray<ShadowMemoryItem>,
  remote: ReadonlyArray<ShadowMemoryItem>,
  limit = 150,
): ShadowMemoryItem[] {
  const map = new Map<string, ShadowMemoryItem>();
  const add = (item: ShadowMemoryItem) => {
    if (item.userId !== userId) return;
    const key = `${item.layer}:${item.key}`;
    const prev = map.get(key);
    if (!prev || item.updatedAt >= prev.updatedAt) {
      map.set(key, item);
    }
  };
  for (const item of remote) add(item);
  for (const item of local) add(item);
  return Array.from(map.values())
    .sort((a, b) => b.importance - a.importance || b.updatedAt - a.updatedAt)
    .slice(0, limit);
}

export function mergeMessagesById(
  userId: string,
  local: ReadonlyArray<ShadowChatMessage>,
  remote: ReadonlyArray<ShadowChatMessage>,
  limit = 120,
): ShadowChatMessage[] {
  const map = new Map<string, ShadowChatMessage>();
  for (const msg of remote) {
    if (msg.userId === userId) map.set(msg.id, msg);
  }
  for (const msg of local) {
    if (msg.userId === userId && !map.has(msg.id)) map.set(msg.id, msg);
  }
  return Array.from(map.values())
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(-limit);
}

export function mergeReactionsByIdempotency(
  userId: string,
  local: ReadonlyArray<ShadowReaction>,
  remote: ReadonlyArray<ShadowReaction>,
  limit = 200,
): ShadowReaction[] {
  const map = new Map<string, ShadowReaction>();
  for (const r of remote) {
    if (r.userId === userId) map.set(r.idempotencyKey, r);
  }
  for (const r of local) {
    if (r.userId === userId && !map.has(r.idempotencyKey)) map.set(r.idempotencyKey, r);
  }
  return Array.from(map.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
}

export function mergeDevicesByEndpoint(
  userId: string,
  local: ReadonlyArray<ShadowDeviceSubscription>,
  remote: ReadonlyArray<ShadowDeviceSubscription>,
): ShadowDeviceSubscription[] {
  const map = new Map<string, ShadowDeviceSubscription>();
  const add = (dev: ShadowDeviceSubscription) => {
    if (dev.userId !== userId || !dev.endpoint) return;
    const prev = map.get(dev.endpoint);
    if (!prev || dev.lastSeenAt >= prev.lastSeenAt) {
      map.set(dev.endpoint, { ...dev, keys: undefined });
    }
  };
  for (const d of remote) add(d);
  for (const d of local) add(d);
  return Array.from(map.values()).sort((a, b) => b.lastSeenAt - a.lastSeenAt);
}

export function mapPrefsToRow(userId: string, prefs: ShadowPreferences): Record<string, unknown> {
  const timezone = sanitizeQuietHoursTimezone(prefs.notifications.quietHours.timezone);
  return {
    user_id: userId,
    enabled: prefs.enabled,
    language: prefs.language,
    arabic_dialect: prefs.arabicDialect,
    tone: prefs.tone,
    intensity: prefs.intensity,
    voice_mode: prefs.voice.mode,
    voice_rate: Number(Math.max(0.7, Math.min(1.2, prefs.voice.speechRate)).toFixed(2)),
    voice_volume: Number(Math.max(0, Math.min(1, prefs.voice.volume)).toFixed(2)),
    voice_uri: prefs.voice.preferredVoiceName ?? null,
    timezone,
    reactions: {
      inAppEnabled: prefs.reactions.inAppEnabled,
      spokenEnabled: prefs.reactions.spokenEnabled,
      smallAchievements: prefs.reactions.smallAchievements,
      majorAchievements: prefs.reactions.majorAchievements,
      celebrationMotion: prefs.reactions.celebrationMotion,
      speakMajorAchievements: prefs.voice.spokenAchievements,
      externalTtsConsent: Boolean(prefs.voice.externalTtsConsent),
      ttsProvider: 'elevenlabs',
    },
    proactive: {
      enabled: prefs.notifications.enabled,
      allAchievementsOnMobile: prefs.notifications.allAchievementsOnMobile,
      categories: prefs.notifications.categories,
      dailyBriefingEnabled: prefs.proactive.dailyBriefing,
      eveningReviewEnabled: prefs.proactive.endOfDayReview,
      weeklyReviewEnabled: prefs.proactive.weeklyReview,
      quietHoursEnabled: prefs.notifications.quietHours.enabled,
      quietHoursStart: prefs.notifications.quietHours.start,
      quietHoursEnd: prefs.notifications.quietHours.end,
      quietHoursTimezone: timezone,
      maxPerDay: Math.max(1, Math.min(20, prefs.notifications.maxPerDay)),
    },
    memory_enabled: prefs.memoryEnabled,
    onboarding_completed: prefs.onboardingCompleted,
  };
}

export function mapRowToPrefs(row: Record<string, unknown>, base: ShadowPreferences): ShadowPreferences {
  const reactionsRaw = (row.reactions ?? {}) as Record<string, unknown>;
  const proactiveRaw = (row.proactive ?? {}) as Record<string, unknown>;
  const categoriesRaw = (proactiveRaw.categories ?? {}) as Partial<Record<ShadowNotificationCategory, boolean>>;
  const updatedMs = typeof row.updated_at === 'string' ? Date.parse(row.updated_at) : base.updatedAt;
  const timezone = sanitizeQuietHoursTimezone(
    typeof row.timezone === 'string'
      ? row.timezone
      : typeof proactiveRaw.quietHoursTimezone === 'string'
        ? proactiveRaw.quietHoursTimezone
        : base.notifications.quietHours.timezone,
  );

  const normalizeTone = (v: unknown): ShadowPreferences['tone'] => {
    if (v === 'calm' || v === 'strategic' || v === 'direct' || v === 'encouraging') return v;
    if (v === 'analytical') return 'strategic';
    if (v === 'supportive') return 'encouraging';
    return base.tone;
  };
  const normalizeIntensity = (v: unknown): ShadowPreferences['intensity'] => {
    if (v === 'light' || v === 'balanced' || v === 'focused') return v;
    if (v === 'minimal') return 'light';
    if (v === 'proactive') return 'focused';
    return base.intensity;
  };
  const normalizeVoiceMode = (v: unknown): ShadowPreferences['voice']['mode'] => {
    if (v === 'text-only' || v === 'text-and-voice' || v === 'voice-first') return v;
    if (v === 'off') return 'text-only';
    if (v === 'voice_first') return 'voice-first';
    if (v === 'on_demand' || v === 'hybrid') return 'text-and-voice';
    return base.voice.mode;
  };

  const voiceMode = normalizeVoiceMode(row.voice_mode);

  return {
    enabled: typeof row.enabled === 'boolean' ? row.enabled : base.enabled,
    language: row.language === 'ar' ? 'ar' : row.language === 'en' ? 'en' : base.language,
    arabicDialect: row.arabic_dialect === 'standard' ? 'standard' : row.arabic_dialect === 'egyptian' ? 'egyptian' : base.arabicDialect,
    tone: normalizeTone(row.tone),
    intensity: normalizeIntensity(row.intensity),
    memoryEnabled: typeof row.memory_enabled === 'boolean' ? row.memory_enabled : base.memoryEnabled,
    onboardingCompleted: typeof row.onboarding_completed === 'boolean' ? row.onboarding_completed : base.onboardingCompleted,
    voice: {
      mode: voiceMode,
      ttsEnabled: voiceMode !== 'text-only',
      spokenAchievements:
        typeof reactionsRaw.spokenEnabled === 'boolean'
          ? reactionsRaw.spokenEnabled
          : typeof reactionsRaw.speakMajorAchievements === 'boolean'
            ? reactionsRaw.speakMajorAchievements
            : base.voice.spokenAchievements,
      speechRate: typeof row.voice_rate === 'number' || typeof row.voice_rate === 'string'
        ? Math.max(0.7, Math.min(1.2, Number(row.voice_rate) || base.voice.speechRate))
        : base.voice.speechRate,
      volume: typeof row.voice_volume === 'number' || typeof row.voice_volume === 'string'
        ? Math.max(0, Math.min(1, Number(row.voice_volume) || base.voice.volume))
        : base.voice.volume,
      preferredVoiceName: typeof row.voice_uri === 'string' && row.voice_uri ? row.voice_uri : 'Omar',
      provider: 'elevenlabs',
      externalTtsConsent:
        typeof reactionsRaw.externalTtsConsent === 'boolean'
          ? reactionsRaw.externalTtsConsent
          : base.voice.externalTtsConsent,
    },
    reactions: {
      inAppEnabled: typeof reactionsRaw.inAppEnabled === 'boolean' ? reactionsRaw.inAppEnabled : base.reactions.inAppEnabled,
      spokenEnabled: typeof reactionsRaw.spokenEnabled === 'boolean' ? reactionsRaw.spokenEnabled : base.reactions.spokenEnabled,
      smallAchievements: typeof reactionsRaw.smallAchievements === 'boolean' ? reactionsRaw.smallAchievements : base.reactions.smallAchievements,
      majorAchievements: typeof reactionsRaw.majorAchievements === 'boolean' ? reactionsRaw.majorAchievements : base.reactions.majorAchievements,
      celebrationMotion: typeof reactionsRaw.celebrationMotion === 'boolean' ? reactionsRaw.celebrationMotion : base.reactions.celebrationMotion,
    },
    notifications: {
      enabled: typeof proactiveRaw.enabled === 'boolean' ? proactiveRaw.enabled : base.notifications.enabled,
      allAchievementsOnMobile:
        typeof proactiveRaw.allAchievementsOnMobile === 'boolean'
          ? proactiveRaw.allAchievementsOnMobile
          : base.notifications.allAchievementsOnMobile,
      categories: { ...base.notifications.categories, ...categoriesRaw },
      quietHours: {
        enabled: typeof proactiveRaw.quietHoursEnabled === 'boolean' ? proactiveRaw.quietHoursEnabled : base.notifications.quietHours.enabled,
        start: typeof proactiveRaw.quietHoursStart === 'string' ? proactiveRaw.quietHoursStart : base.notifications.quietHours.start,
        end: typeof proactiveRaw.quietHoursEnd === 'string' ? proactiveRaw.quietHoursEnd : base.notifications.quietHours.end,
        timezone,
      },
      maxPerDay: typeof proactiveRaw.maxPerDay === 'number' ? Math.max(1, Math.min(20, proactiveRaw.maxPerDay)) : base.notifications.maxPerDay,
    },
    proactive: {
      dailyBriefing:
        typeof proactiveRaw.dailyBriefingEnabled === 'boolean'
          ? proactiveRaw.dailyBriefingEnabled
          : base.proactive.dailyBriefing,
      endOfDayReview:
        typeof proactiveRaw.eveningReviewEnabled === 'boolean'
          ? proactiveRaw.eveningReviewEnabled
          : base.proactive.endOfDayReview,
      weeklyReview:
        typeof proactiveRaw.weeklyReviewEnabled === 'boolean'
          ? proactiveRaw.weeklyReviewEnabled
          : base.proactive.weeklyReview,
    },
    updatedAt: Number.isFinite(updatedMs) ? updatedMs : base.updatedAt,
  };
}

export function mapMemoryToRow(item: ShadowMemoryItem): Record<string, unknown> | null {
  const safeContent = sanitizeMemoryContent(item.content);
  if (!safeContent) return null;
  const id = isValidUuid(item.id) ? item.id : generateShadowUuid();
  return {
    id,
    user_id: item.userId,
    layer: item.layer,
    category: item.category,
    memory_key: item.key.slice(0, 80),
    content: safeContent,
    importance: Math.max(1, Math.min(5, Math.round(item.importance))),
    source: 'user',
  };
}

export function mapRowToMemory(row: Record<string, unknown>): ShadowMemoryItem | null {
  const content = typeof row.content === 'string' ? sanitizeMemoryContent(row.content) : null;
  const userId = typeof row.user_id === 'string' ? row.user_id : '';
  const id = typeof row.id === 'string' ? row.id : '';
  if (!content || !userId || !id) return null;
  const createdAt = typeof row.created_at === 'string' ? Date.parse(row.created_at) : Date.now();
  const updatedAt = typeof row.updated_at === 'string' ? Date.parse(row.updated_at) : createdAt;
  const key =
    typeof row.memory_key === 'string' && row.memory_key.trim()
      ? row.memory_key.trim().toLowerCase()
      : content.toLowerCase().slice(0, 48);
  return {
    id,
    userId,
    layer: row.layer === 'short_term' || row.layer === 'preference' ? row.layer : 'long_term',
    category: (['goal', 'milestone', 'obstacle', 'routine', 'coaching', 'preference', 'summary'].includes(String(row.category))
      ? String(row.category)
      : 'goal') as ShadowMemoryItem['category'],
    key,
    content,
    importance: Math.max(1, Math.min(5, Number(row.importance) || 3)),
    createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    updatedAt: Number.isFinite(updatedAt) ? updatedAt : Date.now(),
  };
}

export function mapMessageToRow(msg: ShadowChatMessage, conversationId: string): Record<string, unknown> {
  return {
    id: isValidUuid(msg.id) ? msg.id : generateShadowUuid(),
    conversation_id: conversationId,
    user_id: msg.userId,
    role: msg.role,
    content: msg.text.slice(0, 4000),
    language: msg.language,
    source: msg.source,
    metadata: {
      moduleContext: msg.moduleContext ?? null,
      proposedActions: msg.proposedActions ?? [],
      errorCode: msg.errorCode ?? null,
    },
    created_at: new Date(msg.createdAt).toISOString(),
  };
}

export function mapRowToMessage(row: Record<string, unknown>): ShadowChatMessage | null {
  const id = typeof row.id === 'string' ? row.id : '';
  const userId = typeof row.user_id === 'string' ? row.user_id : '';
  const text = typeof row.content === 'string' ? row.content : '';
  if (!id || !userId || !text) return null;
  const meta = (row.metadata ?? {}) as Record<string, unknown>;
  const createdAt = typeof row.created_at === 'string' ? Date.parse(row.created_at) : Date.now();
  const sourceVal = String(row.source ?? 'local_coach');
  const source: ShadowChatMessage['source'] =
    sourceVal === 'ai' || sourceVal === 'local_coach' || sourceVal === 'achievement' || sourceVal === 'fallback' || sourceVal === 'user'
      ? sourceVal
      : 'local_coach';
  return {
    id,
    conversationId: typeof row.conversation_id === 'string' ? row.conversation_id : 'main',
    userId,
    role: row.role === 'user' || row.role === 'system' ? row.role : 'shadow',
    text,
    language: row.language === 'ar' ? 'ar' : 'en',
    createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    source,
    moduleContext: typeof meta.moduleContext === 'string' ? (meta.moduleContext as ShadowChatMessage['moduleContext']) : undefined,
    proposedActions: Array.isArray(meta.proposedActions) ? (meta.proposedActions as ShadowChatMessage['proposedActions']) : undefined,
    errorCode: typeof meta.errorCode === 'string' ? meta.errorCode : null,
  };
}

export function mapEventToRow(event: ShadowAchievementEvent): Record<string, unknown> {
  return {
    user_id: event.userId,
    idempotency_key: event.idempotencyKey.slice(0, 220),
    event_type: event.eventType.slice(0, 64),
    source_module: event.sourceModule.slice(0, 32),
    record_id: event.recordId ? event.recordId.slice(0, 120) : null,
    title: event.title.slice(0, 160),
    importance: event.importance,
    delivery_status: event.deliveryStatus,
    metadata: event.metadata,
    completed_at: new Date(event.completedAt).toISOString(),
  };
}

export function mapReactionToRow(reaction: ShadowReaction): Record<string, unknown> {
  return {
    user_id: reaction.userId,
    event_id: null,
    idempotency_key: reaction.idempotencyKey.slice(0, 220),
    event_type: reaction.eventType.slice(0, 64),
    source_module: reaction.sourceModule.slice(0, 32),
    importance: reaction.importance,
    language: reaction.language,
    reaction_text: reaction.text.slice(0, 600),
    spoken: reaction.spoken,
    dismissed: reaction.dismissed,
    created_at: new Date(reaction.createdAt).toISOString(),
  };
}

export function mapRowToReaction(row: Record<string, unknown>): ShadowReaction | null {
  const id = typeof row.id === 'string' ? row.id : '';
  const userId = typeof row.user_id === 'string' ? row.user_id : '';
  const idempotencyKey = typeof row.idempotency_key === 'string' ? row.idempotency_key : '';
  const text = typeof row.reaction_text === 'string' ? row.reaction_text : '';
  if (!id || !userId || !idempotencyKey || !text) return null;
  const createdAt = typeof row.created_at === 'string' ? Date.parse(row.created_at) : Date.now();
  return {
    id,
    eventId: typeof row.event_id === 'string' ? row.event_id : id,
    idempotencyKey,
    userId,
    eventType: String(row.event_type ?? 'quest_completed') as ShadowReaction['eventType'],
    sourceModule: String(row.source_module ?? 'dashboard') as ShadowReaction['sourceModule'],
    importance: String(row.importance ?? 'regular') as ShadowReaction['importance'],
    language: row.language === 'ar' ? 'ar' : 'en',
    text,
    createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    spoken: Boolean(row.spoken),
    dismissed: Boolean(row.dismissed),
  };
}

export function mapRowToDevice(row: Record<string, unknown>, userId: string): ShadowDeviceSubscription | null {
  const id = typeof row.id === 'string' ? row.id : '';
  const endpoint = typeof row.endpoint === 'string' ? row.endpoint : '';
  if (!id || !endpoint) return null;
  const createdAt = typeof row.created_at === 'string' ? Date.parse(row.created_at) : Date.now();
  const lastSeenAt = typeof row.last_seen_at === 'string' ? Date.parse(row.last_seen_at) : createdAt;
  const platform = ['android', 'ios', 'desktop', 'unknown'].includes(String(row.platform))
    ? (String(row.platform) as ShadowDeviceSubscription['platform'])
    : 'unknown';
  return {
    id,
    userId,
    deviceLabel: typeof row.device_label === 'string' ? row.device_label : 'STRYVEN Device',
    platform,
    endpoint,
    keys: undefined,
    enabled: row.enabled !== false,
    categories: (row.categories ?? {}) as Record<ShadowNotificationCategory, boolean>,
    createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    lastSeenAt: Number.isFinite(lastSeenAt) ? lastSeenAt : Date.now(),
  };
}
