/**
 * Pickup or delivery.
 *
 * The app was built on one assumption — you collect from a shop — and it ran
 * all the way through: the header says COLLECT FROM, the kitchen is tied to
 * the store that cooks, a ready meal made at Alade cannot be had in Ile-Ife.
 * Delivery does not remove any of that. It changes who carries the bag.
 *
 * ──────────────────────────────────────────────────────────────────────
 * WHAT THIS FILE DOES NOT KNOW: where you are. There is no geocoding, no
 * distance, no zones and no rider. The fee below is flat and invented, and
 * the address is a line of text that a human reads — which is honest about
 * what a frontend can do, and is also roughly how the business works today.
 *
 * A real delivery needs a zone table and a courier integration, and both
 * belong on a server. Until then this file must never imply the app knows
 * whether an address is reachable or what it costs to reach.
 * ──────────────────────────────────────────────────────────────────────
 */

import { storage } from './storage';

export type Mode = 'pickup' | 'delivery';

/**
 * PLACEHOLDER — invented, confirm before launch. Flat, because a frontend
 * cannot work out distance, and a figure that pretends to be calculated is
 * worse than one that is plainly a standard charge.
 */
export const DELIVERY_FEE = 3_500;
export const DELIVERY_FEE_IS_PLACEHOLDER = true;

export interface Fulfilment {
  mode: Mode;
  /** Free text. Nothing validates it; a person reads it and calls you. */
  address?: string;
  /** For the rider, and for the call when the street is hard to find. */
  phone?: string;
}

const KEY = 'fudfarmer_customer_fulfilment';

const listeners = new Set<() => void>();
function emit(): void { listeners.forEach((l) => l()); }

export function subscribeFulfilment(cb: () => void): () => void {
  listeners.add(cb);
  const off = storage.subscribeExternal(KEY, cb);
  return () => { listeners.delete(cb); off(); };
}

const DEFAULT: Fulfilment = { mode: 'pickup' };
let cachedRaw: string | null = null;
let cached: Fulfilment = DEFAULT;

/** Pickup is the default and stays the default. It is the thing the business
 *  is set up to do, and it costs the customer nothing. */
export function fulfilmentSnapshot(): Fulfilment {
  try {
    const raw = storage.getItem(KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cached = raw ? (JSON.parse(raw) as Fulfilment) : DEFAULT;
    }
    return cached;
  } catch { return DEFAULT; }
}

export function serverFulfilmentSnapshot(): Fulfilment { return DEFAULT; }

export function setFulfilment(next: Fulfilment): void {
  try { storage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
  emit();
}

/** What delivery adds to an order. Zero for pickup — said as a number rather
 *  than hidden, so the two modes can be compared at a glance. */
export function feeFor(mode: Mode): number {
  return mode === 'delivery' ? DELIVERY_FEE : 0;
}

/**
 * Whether an order can actually be placed.
 *
 * A delivery with nowhere to go is the one failure mode here that costs
 * someone their money, so it is blocked rather than warned about.
 */
export function ready(f: Fulfilment): { ok: true } | { ok: false; why: string } {
  if (f.mode === 'pickup') return { ok: true };
  if (!f.address?.trim()) return { ok: false, why: 'Add the address to deliver to.' };
  if (!f.phone?.trim()) return { ok: false, why: 'Add a phone number for the rider.' };
  return { ok: true };
}
