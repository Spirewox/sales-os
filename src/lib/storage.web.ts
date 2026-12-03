/**
 * Synchronous key-value storage — web.
 *
 * See storage.ts for why this is split by platform. On web `localStorage` is
 * already synchronous, already persistent and already shared between tabs, so
 * it needs no help from expo-sqlite.
 *
 * Every access is wrapped: `localStorage` throws outright in a Safari private
 * window and when site data is blocked, and a thrown read here would take down
 * whichever screen was rendering.
 *
 * `app.json` sets `web.output: "single"`, so this bundle only ever runs in a
 * browser — there is no server render to guard against. The `server*Snapshot`
 * functions in the stores are kept anyway: they cost nothing and they are what
 * `useSyncExternalStore` falls back to if that ever changes.
 */

import type { SyncStorage } from './storage';

export const storage: SyncStorage = {
  getItem(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* private mode, or the quota is full */
    }
  },
  removeItem(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ditto */
    }
  },
  subscribeExternal(key, cb) {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) cb();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  },
};
