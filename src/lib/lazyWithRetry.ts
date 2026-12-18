import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const RELOAD_STORAGE_PREFIX = 'stryven:chunk-reload:';
const RELOAD_COOLDOWN_MS = 30_000;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface RetryImportOptions {
  key?: string;
  maxRetries?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  storage?: StorageLike | null;
  reload?: (() => void) | null;
  now?: () => number;
}

const DYNAMIC_IMPORT_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /loading chunk [\w-]+ failed/i,
  /chunkloaderror/i,
  /unable to preload css/i,
];

export function isDynamicImportError(error: unknown): boolean {
  const name =
    error && typeof error === 'object' && 'name' in error && typeof error.name === 'string'
      ? error.name
      : '';
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
          ? error.message
          : '';

  const combined = `${name} ${message}`.trim();
  if (!combined) return false;
  return DYNAMIC_IMPORT_ERROR_PATTERNS.some((pattern) => pattern.test(combined));
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.sessionStorage ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function getDefaultReload(): (() => void) | null {
  try {
    return typeof window !== 'undefined' && typeof window.location?.reload === 'function'
      ? () => window.location.reload()
      : null;
  } catch {
    return null;
  }
}

function safeGetItem(storage: StorageLike | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(storage: StorageLike | null, key: string, value: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    /* ignore storage quota or privacy-mode errors */
  }
}

function safeRemoveItem(storage: StorageLike | null, key: string): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    /* ignore storage errors */
  }
}

export async function retryImport<T>(
  importer: () => Promise<T>,
  options: RetryImportOptions = {},
): Promise<T> {
  const {
    key = 'module',
    maxRetries = 2,
    baseDelayMs = 250,
    sleep = defaultSleep,
    storage = getDefaultStorage(),
    reload = getDefaultReload(),
    now = () => Date.now(),
  } = options;

  const storageKey = `${RELOAD_STORAGE_PREFIX}${key}`;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const mod = await importer();
      safeRemoveItem(storage, storageKey);
      return mod;
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries && isDynamicImportError(error)) {
        await sleep(baseDelayMs * (attempt + 1));
        continue;
      }
      break;
    }
  }

  if (isDynamicImportError(lastError) && reload) {
    const rawPrevious = safeGetItem(storage, storageKey);
    const previousTimestamp = rawPrevious ? Number(rawPrevious) : NaN;
    const withinCooldown =
      Number.isFinite(previousTimestamp) && now() - previousTimestamp < RELOAD_COOLDOWN_MS;

    if (!withinCooldown) {
      safeSetItem(storage, storageKey, String(now()));
      reload();
      // Hold suspense briefly while the browser navigates to the refreshed document.
      return new Promise<T>(() => {});
    }
  }

  throw lastError;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  key: string,
  importer: () => Promise<{ default: T }>,
): LazyExoticComponent<T> {
  return lazy(() => retryImport(importer, { key }));
}
