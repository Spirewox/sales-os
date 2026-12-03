/**
 * The basket.
 *
 * Kept in device storage and read through useSyncExternalStore, same as the
 * session — so a half-built order survives a dropped connection or an
 * accidental back-swipe, which on a phone happens constantly.
 *
 * Nothing here is an order. The basket becomes a *purchase request* when the
 * customer hands off to WhatsApp, and only becomes an order when staff log
 * the sale in the CRM.
 */

import { storage } from './storage';

const CART_KEY = 'fudfarmer_customer_cart';

export interface CartLine {
  productId: string;
  qty: number;
}

const listeners = new Set<() => void>();
function emit(): void { listeners.forEach((l) => l()); }

export function subscribeCart(cb: () => void): () => void {
  listeners.add(cb);
  const off = storage.subscribeExternal(CART_KEY, cb);
  return () => { listeners.delete(cb); off(); };
}

// Cached against the raw string so getSnapshot returns a stable reference.
let cachedRaw: string | null = null;
let cachedCart: CartLine[] = [];
const EMPTY: CartLine[] = [];

export function cartSnapshot(): CartLine[] {
  try {
    const raw = storage.getItem(CART_KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedCart = raw ? (JSON.parse(raw) as CartLine[]) : [];
    }
    return cachedCart;
  } catch { return EMPTY; }
}

export function serverCartSnapshot(): CartLine[] { return EMPTY; }

function write(lines: CartLine[]): void {
  try { storage.setItem(CART_KEY, JSON.stringify(lines)); } catch { /* private mode */ }
  emit();
}

/** Quantities are fractional on purpose: meat and fish sell by the kilo, and
 *  "1.5 kg of beef" is a normal thing to want. */
export function setQty(productId: string, qty: number): void {
  const lines = cartSnapshot().filter((l) => l.productId !== productId);
  if (qty > 0) lines.push({ productId, qty });
  write(lines);
}

export function addQty(productId: string, delta: number): void {
  const current = cartSnapshot().find((l) => l.productId === productId)?.qty ?? 0;
  // Round to 1dp so repeated ±0.5 taps never drift into 1.4999999.
  setQty(productId, Math.max(0, Math.round((current + delta) * 10) / 10));
}

export function qtyOf(productId: string): number {
  return cartSnapshot().find((l) => l.productId === productId)?.qty ?? 0;
}

export function clearCart(): void { write([]); }
