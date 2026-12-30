import { isSupabaseConfigured, supabase } from '../supabase';
import type {
  ShadowAchievementEvent,
  ShadowChatMessage,
  ShadowDeviceSubscription,
  ShadowMemoryItem,
  ShadowPreferences,
  ShadowReaction,
} from './types';
import {
  generateShadowUuid,
  isValidUuid,
  mapMemoryToRow,
  mapMessageToRow,
  mapPrefsToRow,
  mapReactionToRow,
  mapEventToRow,
  mapRowToDevice,
  mapRowToMemory,
  mapRowToMessage,
  mapRowToPrefs,
  mapRowToReaction,
  type ShadowSyncOp,
} from './sync';

function isMissingShadowSchemaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { code?: unknown; message?: unknown; details?: unknown };
  const code = typeof e.code === 'string' ? e.code.toUpperCase() : '';
  const text = `${String(e.message ?? '')} ${String(e.details ?? '')}`.toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === '42703' ||
    text.includes('does not exist') ||
    text.includes('could not find the table') ||
    text.includes('schema cache')
  );
}

async function hasLiveCloudAuth(): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    const { data } = await supabase.auth.getSession();
    return Boolean(data.session?.access_token && data.session.user?.id);
  } catch {
    return false;
  }
}

export interface ShadowCloudHydrationResult {
  ok: boolean;
  schemaMissing: boolean;
  authRequired: boolean;
  offline: boolean;
  localOnly: boolean;
  conversationId: string | null;
  prefs: ShadowPreferences | null;
  messages: ShadowChatMessage[];
  memories: ShadowMemoryItem[];
  reactions: ShadowReaction[];
  devices: ShadowDeviceSubscription[];
  error?: string;
}

export async function ensureShadowConversationId(
  userId: string,
  cachedConversationId: string | null,
  language: ShadowPreferences['language'],
): Promise<{ id: string | null; schemaMissing: boolean }> {
  if (!(await hasLiveCloudAuth())) return { id: cachedConversationId, schemaMissing: false };
  try {
    const { data: existing, error: selErr } = await supabase
      .from('shadow_conversations')
      .select('id, updated_at')
      .eq('user_id', userId)
      .eq('is_archived', false)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (selErr) {
      if (isMissingShadowSchemaError(selErr)) return { id: cachedConversationId, schemaMissing: true };
      return { id: cachedConversationId, schemaMissing: false };
    }
    if (existing?.id && isValidUuid(String(existing.id))) {
      return { id: String(existing.id), schemaMissing: false };
    }

    const newId = isValidUuid(cachedConversationId) ? cachedConversationId! : generateShadowUuid();
    const { error: insErr } = await supabase.from('shadow_conversations').upsert(
      {
        id: newId,
        user_id: userId,
        title: 'Shadow Session',
        language,
        is_archived: false,
      },
      { onConflict: 'id' },
    );
    if (insErr) {
      return { id: cachedConversationId, schemaMissing: isMissingShadowSchemaError(insErr) };
    }
    return { id: newId, schemaMissing: false };
  } catch {
    return { id: cachedConversationId, schemaMissing: false };
  }
}

export async function hydrateShadowFromCloud(params: {
  userId: string;
  basePrefs: ShadowPreferences;
  cachedConversationId: string | null;
}): Promise<ShadowCloudHydrationResult> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      schemaMissing: false,
      authRequired: false,
      offline: false,
      localOnly: true,
      conversationId: params.cachedConversationId,
      prefs: null,
      messages: [],
      memories: [],
      reactions: [],
      devices: [],
      error: 'Cloud sync is not configured for this environment.',
    };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      schemaMissing: false,
      authRequired: false,
      offline: true,
      localOnly: false,
      conversationId: params.cachedConversationId,
      prefs: null,
      messages: [],
      memories: [],
      reactions: [],
      devices: [],
    };
  }
  if (!(await hasLiveCloudAuth())) {
    return {
      ok: false,
      schemaMissing: false,
      authRequired: true,
      offline: false,
      localOnly: false,
      conversationId: params.cachedConversationId,
      prefs: null,
      messages: [],
      memories: [],
      reactions: [],
      devices: [],
      error: 'Sign in with a cloud account to sync Shadow across devices.',
    };
  }

  try {
    const conv = await ensureShadowConversationId(
      params.userId,
      params.cachedConversationId,
      params.basePrefs.language,
    );
    if (conv.schemaMissing) {
      return {
        ok: false,
        schemaMissing: true,
        authRequired: false,
        offline: false,
        localOnly: false,
        conversationId: params.cachedConversationId,
        prefs: null,
        messages: [],
        memories: [],
        reactions: [],
        devices: [],
        error: 'Shadow tables/columns are missing on Supabase. Apply migrations 20261229000000 and 20261230000000.',
      };
    }

    const [prefsRes, msgsRes, memRes, rxnRes, devRes] = await Promise.all([
      supabase.from('shadow_preferences').select('*').eq('user_id', params.userId).maybeSingle(),
      conv.id
        ? supabase
            .from('shadow_messages')
            .select('*')
            .eq('user_id', params.userId)
            .eq('conversation_id', conv.id)
            .order('created_at', { ascending: true })
            .limit(120)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from('shadow_memories')
        .select('*')
        .eq('user_id', params.userId)
        .order('updated_at', { ascending: false })
        .limit(150),
      supabase
        .from('shadow_reactions')
        .select('*')
        .eq('user_id', params.userId)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('shadow_push_subscriptions')
        .select('id, endpoint, device_label, platform, categories, enabled, created_at, last_seen_at')
        .eq('user_id', params.userId)
        .order('last_seen_at', { ascending: false }),
    ]);

    const anyError = prefsRes.error || msgsRes.error || memRes.error || rxnRes.error || devRes.error;
    if (anyError && isMissingShadowSchemaError(anyError)) {
      return {
        ok: false,
        schemaMissing: true,
        authRequired: false,
        offline: false,
        localOnly: false,
        conversationId: conv.id,
        prefs: null,
        messages: [],
        memories: [],
        reactions: [],
        devices: [],
        error: 'Shadow tables/columns are missing on Supabase. Apply migrations 20261229000000 and 20261230000000.',
      };
    }
    if (anyError) {
      return {
        ok: false,
        schemaMissing: false,
        authRequired: anyError.code === '42501' || anyError.code === 'PGRST301',
        offline: false,
        localOnly: false,
        conversationId: conv.id,
        prefs: null,
        messages: [],
        memories: [],
        reactions: [],
        devices: [],
        error: anyError.message || 'Could not read Shadow records from cloud.',
      };
    }

    const prefs = prefsRes.data ? mapRowToPrefs(prefsRes.data as Record<string, unknown>, params.basePrefs) : null;
    const messages = Array.isArray(msgsRes.data)
      ? msgsRes.data
          .map((r) => mapRowToMessage(r as Record<string, unknown>))
          .filter((m): m is ShadowChatMessage => Boolean(m))
      : [];
    const memories = Array.isArray(memRes.data)
      ? memRes.data
          .map((r) => mapRowToMemory(r as Record<string, unknown>))
          .filter((m): m is ShadowMemoryItem => Boolean(m))
      : [];
    const reactions = Array.isArray(rxnRes.data)
      ? rxnRes.data
          .map((r) => mapRowToReaction(r as Record<string, unknown>))
          .filter((r): r is ShadowReaction => Boolean(r))
      : [];
    const devices = Array.isArray(devRes.data)
      ? devRes.data
          .map((r) => mapRowToDevice(r as Record<string, unknown>, params.userId))
          .filter((d): d is ShadowDeviceSubscription => Boolean(d))
      : [];

    return {
      ok: true,
      schemaMissing: false,
      authRequired: false,
      offline: false,
      localOnly: false,
      conversationId: conv.id,
      prefs,
      messages,
      memories,
      reactions,
      devices,
    };
  } catch (err) {
    return {
      ok: false,
      schemaMissing: false,
      authRequired: false,
      offline: false,
      localOnly: false,
      conversationId: params.cachedConversationId,
      prefs: null,
      messages: [],
      memories: [],
      reactions: [],
      devices: [],
      error: err instanceof Error ? err.message : 'Cloud hydration failed.',
    };
  }
}

export async function executeShadowSyncOp(
  op: ShadowSyncOp,
  conversationId: string | null,
): Promise<{ ok: boolean; schemaMissing: boolean; permanent: boolean; error?: string }> {
  if (!(await hasLiveCloudAuth())) {
    return { ok: false, schemaMissing: false, permanent: false, error: 'Offline or unauthenticated' };
  }

  try {
    switch (op.kind) {
      case 'upsert_prefs': {
        const prefs = op.payload.prefs as ShadowPreferences | undefined;
        if (!prefs) return { ok: true, schemaMissing: false, permanent: true };
        const { error } = await supabase
          .from('shadow_preferences')
          .upsert(mapPrefsToRow(op.userId, prefs), { onConflict: 'user_id' });
        if (error) {
          return {
            ok: false,
            schemaMissing: isMissingShadowSchemaError(error),
            permanent: false,
            error: error.message,
          };
        }
        return { ok: true, schemaMissing: false, permanent: false };
      }

      case 'upsert_message': {
        const msg = op.payload.message as ShadowChatMessage | undefined;
        if (!msg) return { ok: true, schemaMissing: false, permanent: true };
        const conv = await ensureShadowConversationId(op.userId, conversationId, msg.language);
        if (!conv.id) {
          return { ok: false, schemaMissing: conv.schemaMissing, permanent: false, error: 'Conversation unavailable' };
        }
        const { error } = await supabase
          .from('shadow_messages')
          .upsert(mapMessageToRow(msg, conv.id), { onConflict: 'id' });
        if (error) {
          return {
            ok: false,
            schemaMissing: isMissingShadowSchemaError(error),
            permanent: false,
            error: error.message,
          };
        }
        return { ok: true, schemaMissing: false, permanent: false };
      }

      case 'clear_messages': {
        const targetConv = (typeof op.payload.conversationId === 'string' && op.payload.conversationId) || conversationId;
        const query = supabase.from('shadow_messages').delete().eq('user_id', op.userId);
        const { error } = targetConv ? await query.eq('conversation_id', targetConv) : await query;
        if (error) {
          return {
            ok: false,
            schemaMissing: isMissingShadowSchemaError(error),
            permanent: false,
            error: error.message,
          };
        }
        return { ok: true, schemaMissing: false, permanent: false };
      }

      case 'upsert_memory': {
        const item = op.payload.memory as ShadowMemoryItem | undefined;
        if (!item) return { ok: true, schemaMissing: false, permanent: true };
        const row = mapMemoryToRow(item);
        if (!row) return { ok: true, schemaMissing: false, permanent: true };
        const { error } = await supabase
          .from('shadow_memories')
          .upsert(row, { onConflict: 'id' });
        if (error) {
          return {
            ok: false,
            schemaMissing: isMissingShadowSchemaError(error),
            permanent: false,
            error: error.message,
          };
        }
        return { ok: true, schemaMissing: false, permanent: false };
      }

      case 'delete_memory': {
        const memoryId = typeof op.payload.memoryId === 'string' ? op.payload.memoryId : '';
        if (!memoryId || !isValidUuid(memoryId)) return { ok: true, schemaMissing: false, permanent: true };
        const { error } = await supabase
          .from('shadow_memories')
          .delete()
          .eq('user_id', op.userId)
          .eq('id', memoryId);
        if (error) {
          return {
            ok: false,
            schemaMissing: isMissingShadowSchemaError(error),
            permanent: false,
            error: error.message,
          };
        }
        return { ok: true, schemaMissing: false, permanent: false };
      }

      case 'clear_memories': {
        const { error } = await supabase.from('shadow_memories').delete().eq('user_id', op.userId);
        if (error) {
          return {
            ok: false,
            schemaMissing: isMissingShadowSchemaError(error),
            permanent: false,
            error: error.message,
          };
        }
        return { ok: true, schemaMissing: false, permanent: false };
      }

      case 'upsert_event': {
        const event = op.payload.event as ShadowAchievementEvent | undefined;
        if (!event) return { ok: true, schemaMissing: false, permanent: true };
        const { error } = await supabase
          .from('shadow_achievement_events')
          .upsert(mapEventToRow(event), { onConflict: 'user_id,idempotency_key' });
        if (error) {
          return {
            ok: false,
            schemaMissing: isMissingShadowSchemaError(error),
            permanent: false,
            error: error.message,
          };
        }
        return { ok: true, schemaMissing: false, permanent: false };
      }

      case 'upsert_reaction': {
        const reaction = op.payload.reaction as ShadowReaction | undefined;
        if (!reaction) return { ok: true, schemaMissing: false, permanent: true };
        const { error } = await supabase
          .from('shadow_reactions')
          .upsert(mapReactionToRow(reaction), { onConflict: 'user_id,idempotency_key' });
        if (error) {
          return {
            ok: false,
            schemaMissing: isMissingShadowSchemaError(error),
            permanent: false,
            error: error.message,
          };
        }
        return { ok: true, schemaMissing: false, permanent: false };
      }

      default:
        return { ok: true, schemaMissing: false, permanent: true };
    }
  } catch (err) {
    return {
      ok: false,
      schemaMissing: isMissingShadowSchemaError(err),
      permanent: false,
      error: err instanceof Error ? err.message : 'Sync failed.',
    };
  }
}
