/**
 * Synchronous key-value storage — native.
 *
 * Every piece of state in this app is read through React's
 * `useSyncExternalStore`, which demands a SYNCHRONOUS `getSnapshot`. That rules
 * out AsyncStorage and anything else promise-based: an async read would force
 * the store into `useEffect`-copies-storage-into-state, which is the pattern
 * the web app was deliberately written to avoid.
 *
 * `expo-sqlite/kv-store` is the one Expo-first store with a synchronous
 * surface. Verified against the installed package rather than the docs —
 * `SQLiteStorage` declares `getItemSync`, `setItemSync` and `removeItemSync`.
 *
 * Web gets its own copy of this file (`storage.web.ts`) backed by
 * `localStorage`, because expo-sqlite on web needs a WASM build and
 * cross-origin isolation headers for something `localStorage` already does.
 * Metro picks the right one by extension; nothing else in the app knows.
 */

import Storage from 'expo-sqlite/kv-store';

export interface SyncStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  /**
   * Fires when the key changed in ANOTHER copy of the app — a second browser
   * tab. A phone has no second tab, so this is a no-op here and real only on
   * web. Callers still have their own in-process listener set; this is purely
   * the cross-document channel.
   */
  subscribeExternal(key: string, cb: () => void): () => void;
}

export const storage: SyncStorage = {
  getItem(key) {
    try {
      return Storage.getItemSync(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      Storage.setItemSync(key, value);
    } catch {
      /* a failed write must never take the screen down with it */
    }
  },
  removeItem(key) {
    try {
      Storage.removeItemSync(key);
    } catch {
      /* ditto */
    }
  },
  subscribeExternal() {
    return () => {};
  },
};
