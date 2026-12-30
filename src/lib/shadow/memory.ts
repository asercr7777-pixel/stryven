import type { ShadowMemoryItem } from './types';

const SENSITIVE_MEMORY_PATTERN =
  /\b(password|passwd|access[_ -]?token|refresh[_ -]?token|service[_ -]?role|api[_ -]?key|secret[_ -]?key|credit card|cvv|ssn|private[_ -]?key)\b/i;

export const MAX_MEMORIES_PER_USER = 150;
export const MAX_MEMORY_CONTENT_CHARS = 500;

export function isSensitiveMemoryContent(text: string): boolean {
  if (!text) return false;
  if (SENSITIVE_MEMORY_PATTERN.test(text)) return true;
  if (/eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\./.test(text)) return true;
  if (/\b\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}\b/.test(text)) return true;
  return false;
}

export function sanitizeMemoryContent(raw: string): string | null {
  const clean = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_MEMORY_CONTENT_CHARS);
  if (clean.length < 3) return null;
  if (isSensitiveMemoryContent(clean)) return null;
  return clean;
}

export function createMemoryItem(params: {
  userId: string;
  layer: ShadowMemoryItem['layer'];
  category: ShadowMemoryItem['category'];
  key: string;
  content: string;
  importance?: number;
  now?: number;
}): ShadowMemoryItem | null {
  if (!params.userId.trim()) return null;
  const content = sanitizeMemoryContent(params.content);
  if (!content) return null;
  const key = params.key.trim().toLowerCase().slice(0, 80);
  if (!key) return null;
  const now = params.now ?? Date.now();
  const importance = Math.max(1, Math.min(5, Math.round(params.importance ?? 3)));
  const generatedId =
    typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `mem-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id: generatedId,
    userId: params.userId,
    layer: params.layer,
    category: params.category,
    key,
    content,
    importance,
    createdAt: now,
    updatedAt: now,
  };
}

export function upsertMemoryItem(
  existing: ReadonlyArray<ShadowMemoryItem>,
  incoming: ShadowMemoryItem,
): ShadowMemoryItem[] {
  const userScoped = existing.filter((m) => m.userId === incoming.userId);
  const idx = userScoped.findIndex((m) => m.layer === incoming.layer && m.key === incoming.key);
  let next: ShadowMemoryItem[];
  if (idx >= 0) {
    next = userScoped.map((m, i) =>
      i === idx
        ? {
            ...m,
            content: incoming.content,
            category: incoming.category,
            importance: Math.max(m.importance, incoming.importance),
            updatedAt: incoming.updatedAt,
          }
        : m,
    );
  } else {
    next = [incoming, ...userScoped];
  }
  return next
    .sort((a, b) => b.importance - a.importance || b.updatedAt - a.updatedAt)
    .slice(0, MAX_MEMORIES_PER_USER);
}

/**
 * Selects only the most relevant authorized memories for a user query
 * rather than injecting the entire memory archive into every AI request.
 */
export function retrieveRelevantMemories(params: {
  userId: string;
  memories: ReadonlyArray<ShadowMemoryItem>;
  query: string;
  limit?: number;
}): ShadowMemoryItem[] {
  const limit = Math.max(1, Math.min(12, params.limit ?? 6));
  const tokens = new Set(
    params.query
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((t) => t.length >= 3),
  );

  const scoped = params.memories.filter((m) => m.userId === params.userId);
  const scored = scoped.map((item) => {
    const haystack = `${item.category} ${item.key} ${item.content}`.toLowerCase();
    let score = item.importance * 2;
    if (item.layer === 'preference') score += 2;
    if (item.category === 'goal') score += 3;
    for (const token of tokens) {
      if (haystack.includes(token)) score += 4;
    }
    return { item, score };
  });

  return scored
    .sort((a, b) => b.score - a.score || b.item.updatedAt - a.item.updatedAt)
    .slice(0, limit)
    .map((entry) => entry.item);
}

export function editMemoryItemById(
  userId: string,
  memories: ReadonlyArray<ShadowMemoryItem>,
  memoryId: string,
  newContent: string,
  now = Date.now(),
): { next: ShadowMemoryItem[]; updated: ShadowMemoryItem | null } {
  const clean = sanitizeMemoryContent(newContent);
  if (!clean) return { next: [...memories], updated: null };
  let updated: ShadowMemoryItem | null = null;
  const next = memories.map((m) => {
    if (m.userId === userId && m.id === memoryId) {
      updated = { ...m, content: clean, updatedAt: now };
      return updated;
    }
    return m;
  });
  return { next, updated };
}

export function deleteMemoryById(
  userId: string,
  memories: ReadonlyArray<ShadowMemoryItem>,
  memoryId: string,
): ShadowMemoryItem[] {
  return memories.filter((m) => !(m.userId === userId && m.id === memoryId));
}

export function clearUserMemories(
  userId: string,
  memories: ReadonlyArray<ShadowMemoryItem>,
): ShadowMemoryItem[] {
  return memories.filter((m) => m.userId !== userId);
}
