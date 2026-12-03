/**
 * Per-device preferences — currently just the chosen store.
 *
 * Same external-store shape as the session and the basket, so every piece of
 * stored state in this app is read the same way: subscribe, snapshot, stable
 * reference. No effect copies storage into React state.
 */

import { storage } from './storage';
import { STORES } from './catalog';

const STORE_KEY = 'fudfarmer_customer_store';

const listeners = new Set<() => void>();
function emit(): void { listeners.forEach((l) => l()); }

export function subscribeStore(cb: () => void): () => void {
  listeners.add(cb);
  const off = storage.subscribeExternal(STORE_KEY, cb);
  return () => { listeners.delete(cb); off(); };
}

const DEFAULT_STORE = STORES[0].id;

export function storeSnapshot(): string {
  try {
    const saved = storage.getItem(STORE_KEY);
    // Validate against the live store list: a stale id from an old build
    // would otherwise render an empty shopfront.
    return saved && STORES.some((s) => s.id === saved) ? saved : DEFAULT_STORE;
  } catch { return DEFAULT_STORE; }
}

export function serverStoreSnapshot(): string { return DEFAULT_STORE; }

export function setStore(id: string): void {
  try { storage.setItem(STORE_KEY, id); } catch { /* private mode */ }
  emit();
}
