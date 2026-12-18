import test from 'node:test';
import assert from 'node:assert/strict';
import { isDynamicImportError, retryImport, type StorageLike } from './lazyWithRetry.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('isDynamicImportError detects Vite, ESM, and chunk fetch failures accurately', () => {
  assert.equal(
    isDynamicImportError(new TypeError('Failed to fetch dynamically imported module: https://example.com/src/views/Missions.tsx')),
    true,
  );
  assert.equal(
    isDynamicImportError(new Error('Importing a module script failed.')),
    true,
  );
  assert.equal(
    isDynamicImportError(Object.assign(new Error('Loading chunk 42 failed'), { name: 'ChunkLoadError' })),
    true,
  );
  assert.equal(isDynamicImportError(new Error('Regular component bug')), false);
  assert.equal(isDynamicImportError(null), false);
});

test('retryImport recovers from transient module fetch failures and clears previous reload markers', async () => {
  const storage = createMemoryStorage();
  storage.setItem('stryven:chunk-reload:Missions', String(1_000));

  let attempts = 0;
  const delays: number[] = [];
  let reloaded = false;

  const result = await retryImport(
    async () => {
      attempts += 1;
      if (attempts < 3) {
        throw new TypeError('Failed to fetch dynamically imported module: /src/views/Missions.tsx');
      }
      return { ok: true };
    },
    {
      key: 'Missions',
      maxRetries: 2,
      baseDelayMs: 100,
      sleep: async (ms) => {
        delays.push(ms);
      },
      storage,
      reload: () => {
        reloaded = true;
      },
    },
  );

  assert.deepEqual(result, { ok: true });
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [100, 200]);
  assert.equal(reloaded, false);
  assert.equal(storage.getItem('stryven:chunk-reload:Missions'), null);
});

test('retryImport does not retry non-module application errors or force a reload', async () => {
  const storage = createMemoryStorage();
  let attempts = 0;
  let reloaded = false;

  await assert.rejects(
    retryImport(
      async () => {
        attempts += 1;
        throw new SyntaxError('Unexpected token in view code');
      },
      {
        key: 'BrokenView',
        maxRetries: 2,
        sleep: async () => undefined,
        storage,
        reload: () => {
          reloaded = true;
        },
      },
    ),
    /Unexpected token/,
  );

  assert.equal(attempts, 1);
  assert.equal(reloaded, false);
});

test('retryImport reloads once when retries are exhausted and avoids infinite reload loops within cooldown', async () => {
  const storage = createMemoryStorage();
  let reloadCount = 0;
  let clock = 10_000;

  const pendingPromise = retryImport(
    async () => {
      throw new TypeError('Failed to fetch dynamically imported module: /src/views/Missions.tsx');
    },
    {
      key: 'Missions',
      maxRetries: 1,
      baseDelayMs: 10,
      sleep: async () => undefined,
      storage,
      now: () => clock,
      reload: () => {
        reloadCount += 1;
      },
    },
  );

  // Flush microtasks so reload triggers synchronously after final attempt.
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(reloadCount, 1);
  assert.equal(storage.getItem('stryven:chunk-reload:Missions'), '10000');

  // Calling again inside the 30s cooldown must surface the error to ErrorBoundary instead of looping reload().
  clock += 5_000;
  await assert.rejects(
    retryImport(
      async () => {
        throw new TypeError('Failed to fetch dynamically imported module: /src/views/Missions.tsx');
      },
      {
        key: 'Missions',
        maxRetries: 1,
        baseDelayMs: 10,
        sleep: async () => undefined,
        storage,
        now: () => clock,
        reload: () => {
          reloadCount += 1;
        },
      },
    ),
    /Failed to fetch dynamically imported module/,
  );

  assert.equal(reloadCount, 1);
  void pendingPromise;
});
