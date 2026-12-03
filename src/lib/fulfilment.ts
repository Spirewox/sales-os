/**
 * Pickup or delivery.
 *
 * The app was built on one assumption — you collect from a shop — and it ran
 * all the way through: the header says COLLECT FROM, the kitchen is tied to
 * the store that cooks, a ready meal made at Alade cannot be had in Ile-Ife.
 * Delivery does not remove any of that. It changes who carries the bag.
 *
 * This file used to hold the delivery address itself, as two strings. It no
 * longer does. An address is a thing a person owns several of and an order
 * remembers one of (see lib/addresses.ts); what belongs HERE is only the
 * choice — which way, and which of their addresses this time.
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

import { type Address, addressById, saveAddress, usable } from './addresses';
import { storage } from './storage';
import { TIER_OF } from './tiers';
import type { Tier } from './types';

export type Mode = 'pickup' | 'delivery';

/**
 * PLACEHOLDER — invented, confirm before launch. Flat, because a frontend
 * cannot work out distance, and a figure that pretends to be calculated is
 * worse than one that is plainly a standard charge.
 */
export const DELIVERY_FEE = 3_500;

/**
 * Spend this much on goods and the delivery is on us. PLACEHOLDER.
 *
 * The threshold is the reason delivery pricing is a function and not a
 * constant. It is the oldest mechanic in the trade and it works both ways:
 * the customer stops paying ₦3,500 to receive ₦6,000 of fish, and the
 * basket that was going to be ₦38,000 becomes ₦50,000 instead. A flat fee
 * on every order quietly kills the small ones and does nothing for the
 * large ones.
 *
 * Set it to Infinity to switch the threshold off entirely; `quoteDelivery`
 * then simply never finds that route and says nothing about it.
 */
export const FREE_DELIVERY_OVER = 50_000;

export const DELIVERY_PRICING_IS_PLACEHOLDER = true;

export interface Fulfilment {
  mode: Mode;
  /** Which saved address, for a delivery. Pickup ignores it rather than
   *  clearing it, so switching to pickup and back does not lose the choice. */
  addressId?: string;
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

/**
 * Carry an older install's single inline address into the address book.
 *
 * Runs once, at import, before anything renders — a migration inside
 * `getSnapshot` would be a write during render, and `getSnapshot` must be
 * pure. Someone who had typed an address into the old checkout keeps it, as
 * a saved address called Home, instead of opening the app to an empty book
 * and assuming the app lost it.
 */
function migrateLegacyAddress(): void {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return;
    const old = JSON.parse(raw) as Fulfilment & { address?: string; phone?: string };
    if (!old.address && !old.phone) return;
    const next: Fulfilment = { mode: old.mode };
    if (old.address?.trim()) {
      next.addressId = saveAddress({
        label: 'Home',
        line: old.address,
        phone: old.phone ?? '',
      }).id;
    }
    storage.setItem(KEY, JSON.stringify(next));
  } catch { /* a migration that throws must not stop the app booting */ }
}
migrateLegacyAddress();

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

/**
 * What this particular delivery costs.
 *
 * It was a constant, which made delivery a fact about the shop rather than
 * a fact about the order — and a shop that can only ever charge the same
 * ₦3,500 has no way to say "this one is on us". Three outcomes, and the
 * quote carries WHICH, because "Free" with no reason attached reads as a
 * glitch rather than as something earned:
 *
 *   free, by tier       — the rung pays for it, every order, any size
 *   free, by threshold  — this basket is big enough
 *   charged             — and how much more would make it free
 *
 * `goods` is what the customer is actually charged for the food, after any
 * tier discount, not the catalogue total. Measuring the threshold against
 * list prices would promise free delivery at a number they never pay.
 */
export interface DeliveryQuote {
  /** Nothing to add to the order. Zero when free, and zero for pickup. */
  fee: number;
  free: boolean;
  /** What makes it free, as a QUALIFIER rather than a sentence: "over
   *  ₦50,000", "on Platinum". The screens compose it — "Free over ₦50,000",
   *  "delivery free on Platinum" — so the reason can be said in whichever
   *  shape the line it lands in needs, and the word "free" is never in it
   *  twice. Absent when it is not free. */
  why?: string;
  /** How much more of goods would make it free. Zero when it already is,
   *  and zero when no amount of spending would — a tierless customer on a
   *  shop with the threshold switched off. */
  toFree: number;
}

export function quoteDelivery(mode: Mode, goods: number, tier?: Tier): DeliveryQuote {
  // Pickup is not a cheaper delivery, it is a different thing. It carries no
  // reason and no shortfall, because there is nothing to be free OF.
  if (mode === 'pickup') return { fee: 0, free: true, toFree: 0 };

  if (tier && TIER_OF[tier]?.freeDelivery) {
    return { fee: 0, free: true, why: `on ${TIER_OF[tier].label}`, toFree: 0 };
  }

  if (goods >= FREE_DELIVERY_OVER) {
    return { fee: 0, free: true, why: `over ${nairaish(FREE_DELIVERY_OVER)}`, toFree: 0 };
  }

  return {
    fee: DELIVERY_FEE,
    free: false,
    toFree: Number.isFinite(FREE_DELIVERY_OVER)
      ? Math.max(0, FREE_DELIVERY_OVER - goods)
      : 0,
  };
}

/** Local, so this file does not have to import the theme to say a number.
 *  The theme's `naira` is the same thing; duplicating one template literal
 *  is cheaper than a design token reaching into a pricing rule. */
function nairaish(n: number): string {
  return `₦${n.toLocaleString()}`;
}

/** The address this order would go to, or nothing if none is chosen yet. */
export function chosenAddress(f: Fulfilment, list: Address[]): Address | undefined {
  return f.mode === 'delivery' ? addressById(f.addressId, list) : undefined;
}

/**
 * Whether an order can actually be placed.
 *
 * A delivery with nowhere to go is the one failure mode here that costs
 * someone their money, so it is blocked rather than warned about.
 */
export function ready(
  f: Fulfilment,
  list: Address[]
): { ok: true } | { ok: false; why: string } {
  if (f.mode === 'pickup') return { ok: true };
  const a = addressById(f.addressId, list);
  if (!a) return { ok: false, why: 'Choose where to deliver to.' };
  if (!usable(a)) return { ok: false, why: 'That address needs a street and a phone number.' };
  return { ok: true };
}
