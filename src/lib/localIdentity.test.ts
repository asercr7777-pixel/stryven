import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OFFLINE_ACCESS_STORAGE_KEY,
  SESSION_ONLY_AUTH_STORAGE_KEY,
  buildOfflineAccessRecord,
  clearOfflineAccessRecord,
  isSessionOnlyAccess,
  readOfflineAccessRecord,
  setOfflineAccessPersistence,
  writeOfflineAccessRecord,
} from './localIdentity';

function createMemoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear() { values.clear(); },
    getItem(key: string) { return values.get(key) ?? null; },
    key(index: number) { return Array.from(values.keys())[index] ?? null; },
    removeItem(key: string) { values.delete(key); },
    setItem(key: string, value: string) { values.set(key, String(value)); },
  } as Storage;
}

function installFakeWindow(): () => void {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: createMemoryStorage(),
      sessionStorage: createMemoryStorage(),
    },
  });
  return () => {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  };
}

test('Remember Me off stores offline access only in the current tab session', () => {
  const restore = installFakeWindow();
  try {
    assert.equal(setOfflineAccessPersistence(false), true);
    assert.equal(isSessionOnlyAccess(), true);
    assert.equal(window.sessionStorage.getItem(SESSION_ONLY_AUTH_STORAGE_KEY), '1');

    const record = buildOfflineAccessRecord({
      userId: 'user-123',
      email: 'hunter@example.com',
      username: 'Hunter',
      lastOnlineAuthAt: 1_798_300_000_000,
    });
    writeOfflineAccessRecord(record);

    assert.equal(window.sessionStorage.getItem(OFFLINE_ACCESS_STORAGE_KEY) !== null, true);
    assert.equal(window.localStorage.getItem(OFFLINE_ACCESS_STORAGE_KEY), null);
    assert.equal(readOfflineAccessRecord()?.userId, 'user-123');
  } finally {
    restore();
  }
});

test('Remember Me on uses persistent local storage and removes the previous tab-only record', () => {
  const restore = installFakeWindow();
  try {
    assert.equal(setOfflineAccessPersistence(false), true);
    writeOfflineAccessRecord(buildOfflineAccessRecord({
      userId: 'session-user',
      email: 'session@example.com',
    }));

    assert.equal(setOfflineAccessPersistence(true), true);
    assert.equal(isSessionOnlyAccess(), false);
    assert.equal(window.sessionStorage.getItem(SESSION_ONLY_AUTH_STORAGE_KEY), null);
    assert.equal(window.sessionStorage.getItem(OFFLINE_ACCESS_STORAGE_KEY), null);

    writeOfflineAccessRecord(buildOfflineAccessRecord({
      userId: 'remembered-user',
      email: 'remembered@example.com',
    }));
    assert.equal(window.localStorage.getItem(OFFLINE_ACCESS_STORAGE_KEY) !== null, true);
    assert.equal(window.sessionStorage.getItem(OFFLINE_ACCESS_STORAGE_KEY), null);
    assert.equal(readOfflineAccessRecord()?.userId, 'remembered-user');
  } finally {
    restore();
  }
});

test('clearing offline access removes its record from both browser stores', () => {
  const restore = installFakeWindow();
  try {
    setOfflineAccessPersistence(false);
    writeOfflineAccessRecord(buildOfflineAccessRecord({
      userId: 'session-user',
      email: 'session@example.com',
    }));
    window.localStorage.setItem(OFFLINE_ACCESS_STORAGE_KEY, 'legacy');
    clearOfflineAccessRecord();
    assert.equal(window.localStorage.getItem(OFFLINE_ACCESS_STORAGE_KEY), null);
    assert.equal(window.sessionStorage.getItem(OFFLINE_ACCESS_STORAGE_KEY), null);
  } finally {
    restore();
  }
});
