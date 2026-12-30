import type {
  ShadowAchievementEvent,
  ShadowAchievementImportance,
  ShadowEventType,
  ShadowModuleSource,
  ShadowPreferences,
  ShadowReaction,
} from './types';
import { composeContextualReaction } from './personality';

export const SHADOW_ACHIEVEMENT_DOM_EVENT = 'stryven:shadow-achievement';
export const SHADOW_PROCESSED_EVENT_LIMIT = 500;
export const SHADOW_TIMELINE_LIMIT = 200;

export const STREAK_MILESTONES = new Set([3, 7, 14, 21, 30, 60, 100, 180, 365]);
export const RULE_MILESTONES = new Set([5, 10, 25, 50, 100, 250, 500, 1000]);
export const WORKOUT_MILESTONES = new Set([5, 10, 25, 50, 100, 200]);

export function classifyAchievementImportance(
  eventType: ShadowEventType,
  metadata: Record<string, string | number | boolean | null> = {},
): ShadowAchievementImportance {
  if (eventType === 'rank_up') return 'rank_up';
  if (eventType === 'daily_board_cleared') return 'significant';
  if (eventType === 'streak_milestone') return 'consistency';
  if (eventType === 'rank_reward_claimed') return 'significant';
  if (eventType === 'rule_milestone' || eventType === 'workout_milestone') return 'major';
  if (eventType === 'workout_completed') return 'regular';
  if (eventType === 'study_session_completed') {
    const mins = Number(metadata.durationMinutes ?? 0);
    return mins >= 50 ? 'significant' : 'regular';
  }
  if (eventType === 'rule_completed' || eventType === 'quest_completed') return 'small';
  if (eventType === 'custom_quest_completed' || eventType === 'study_task_completed' || eventType === 'study_revision_completed') {
    return 'small';
  }
  return 'regular';
}

export function buildAchievementIdempotencyKey(params: {
  userId: string;
  eventType: ShadowEventType;
  recordId: string | null;
  dateBucket?: string;
}): string {
  const bucket = params.dateBucket ?? new Date().toISOString().slice(0, 10);
  const rec = (params.recordId ?? 'none').trim().slice(0, 80);
  return `${params.userId}:${params.eventType}:${rec}:${bucket}`;
}

export function createShadowAchievementEvent(params: {
  userId: string;
  eventType: ShadowEventType;
  sourceModule: ShadowModuleSource;
  recordId?: string | null;
  title: string;
  completedAt?: number;
  deliveryStatus: 'confirmed' | 'local' | 'queued';
  metadata?: Record<string, string | number | boolean | null>;
  idempotencyKey?: string;
}): ShadowAchievementEvent | null {
  if (!params.userId.trim()) return null;
  const title = params.title.trim().slice(0, 140);
  if (!title) return null;
  const completedAt = params.completedAt ?? Date.now();
  const metadata = params.metadata ?? {};
  const recordId = params.recordId ? String(params.recordId).slice(0, 120) : null;
  const idempotencyKey =
    params.idempotencyKey?.trim() ||
    buildAchievementIdempotencyKey({
      userId: params.userId,
      eventType: params.eventType,
      recordId,
      dateBucket: new Date(completedAt).toISOString().slice(0, 10),
    });

  return {
    id: `evt-${completedAt.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    idempotencyKey,
    userId: params.userId,
    eventType: params.eventType,
    sourceModule: params.sourceModule,
    recordId,
    title,
    completedAt,
    importance: classifyAchievementImportance(params.eventType, metadata),
    deliveryStatus: params.deliveryStatus,
    metadata,
  };
}

export function shouldReactToAchievement(
  event: ShadowAchievementEvent,
  prefs: ShadowPreferences,
  processedKeys: ReadonlySet<string>,
): boolean {
  if (!prefs.enabled) return false;
  if (!prefs.reactions.inAppEnabled) return false;
  // Never celebrate rejected/unverified events; queued offline events wait for confirmation unless explicitly local mode.
  if (event.deliveryStatus === 'queued') return false;
  if (processedKeys.has(event.idempotencyKey)) return false;

  const isSmall = event.importance === 'small';
  const isMajor =
    event.importance === 'major' ||
    event.importance === 'rank_up' ||
    event.importance === 'significant' ||
    event.importance === 'consistency';

  if (isSmall && !prefs.reactions.smallAchievements) return false;
  if (isMajor && !prefs.reactions.majorAchievements) return false;
  return true;
}

export function buildReactionFromEvent(
  event: ShadowAchievementEvent,
  prefs: ShadowPreferences,
  now = Date.now(),
): ShadowReaction {
  return {
    id: `rxn-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    eventId: event.id,
    idempotencyKey: event.idempotencyKey,
    userId: event.userId,
    eventType: event.eventType,
    sourceModule: event.sourceModule,
    importance: event.importance,
    language: prefs.language,
    text: composeContextualReaction(event, prefs),
    createdAt: now,
    spoken: false,
    dismissed: false,
  };
}

export function emitShadowAchievement(params: {
  userId: string | null | undefined;
  eventType: ShadowEventType;
  sourceModule: ShadowModuleSource;
  recordId?: string | null;
  title: string;
  completedAt?: number;
  deliveryStatus: 'confirmed' | 'local' | 'queued';
  metadata?: Record<string, string | number | boolean | null>;
  idempotencyKey?: string;
}): void {
  if (typeof window === 'undefined' || !params.userId) return;
  const event = createShadowAchievementEvent({
    userId: params.userId,
    eventType: params.eventType,
    sourceModule: params.sourceModule,
    recordId: params.recordId ?? null,
    title: params.title,
    completedAt: params.completedAt,
    deliveryStatus: params.deliveryStatus,
    metadata: params.metadata,
    idempotencyKey: params.idempotencyKey,
  });
  if (!event) return;
  window.dispatchEvent(new CustomEvent<ShadowAchievementEvent>(SHADOW_ACHIEVEMENT_DOM_EVENT, { detail: event }));
}
