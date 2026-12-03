/**
 * Announcements: meat shares and sales.
 *
 * Two kinds, deliberately one model, because to a customer they are the same
 * thing — "something is on, and it ends". They differ in what you can do:
 *
 *   share — a whole animal split between buyers. Limited slots, a collection
 *           date, and a real commitment. Joining is a REQUEST, confirmed by
 *           staff on WhatsApp, exactly like an order or an event seat.
 *   sale  — a price cut for a window. Nothing to reserve; you just shop.
 *
 * "Subscribe" means two different things and the app must not blur them:
 *   - joining a specific share (a commitment, tracked per announcement)
 *   - wanting to hear about future ones (marketing consent, already governed
 *     by lib/personalisation.ts — we never create a second parallel opt-in,
 *     because two overlapping consent switches is how consent stops meaning
 *     anything)
 */

import type { Category } from './catalog';
import { storage } from './storage';

export type AnnouncementKind = 'share' | 'sale';

export interface Announcement {
  id: string;
  kind: AnnouncementKind;
  title: string;
  blurb: string;
  emoji: string;
  /** When it closes — for a share, the last day to join; for a sale, its end. */
  endsOn: string;
  /** Shops it applies to. Undefined = everywhere. */
  stores?: string[];
  /**
   * The shelf this belongs beside, for a share. A ram share is the thing
   * someone browsing the Ram shelf most wants to know about, and burying it
   * on a separate screen means the people closest to buying never see it.
   */
  category?: Category;

  /* ── share only ── */
  /** Naira per share. */
  pricePerShare?: number;
  /** Roughly what one share yields. */
  yieldPerShare?: string;
  totalShares?: number;
  sharesLeft?: number;
  /** When the meat is cut and collected. */
  collectionOn?: string;

  /* ── sale only ── */
  /** e.g. 20 for "20% off". */
  discountPct?: number;
  /** SKUs the sale covers. Undefined = everything. */
  skus?: string[];
}

/**
 * PLACEHOLDER CONTENT — these are illustrative. Real shares and sales come
 * from the CRM once staff can publish them; nothing here should be shown to a
 * customer as a genuine offer.
 *
 * The dates are relative to today rather than fixed, because fixed ones go
 * stale: these were written for early November and by the time anyone looked
 * at the screen every one of them had closed, so the feature rendered as an
 * empty list and looked broken rather than unseeded.
 */
const inDays = (n: number): string => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
export const ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'sh-cow-nov',
    kind: 'share',
    title: 'Whole cow share',
    blurb: 'One beast, split 24 ways. Cut to order and bagged for each share.',
    emoji: '\u{1F404}',
    pricePerShare: 85_000,
    yieldPerShare: 'about 12kg, mixed cuts',
    totalShares: 24,
    sharesLeft: 9,
    collectionOn: inDays(9),
    endsOn: inDays(6),
    // Runs at every shop. It was Lagos-only, which meant an Ile-Ife customer
    // never saw a cow share at all — the two Ile-Ife shops only ever had the
    // ram, so the feature looked like it had one thing in it.
    category: 'Cow',
  },
  {
    id: 'sh-ram-nov',
    kind: 'share',
    title: 'Ram share',
    blurb: 'Half or quarter ram, cleaned and portioned.',
    emoji: '\u{1F40F}',
    pricePerShare: 48_000,
    yieldPerShare: 'about 7kg',
    totalShares: 12,
    sharesLeft: 2,
    collectionOn: inDays(4),
    endsOn: inDays(1),
    stores: ['asherifa', 'crownland'],
    category: 'Ram',
  },
  {
    id: 'sa-fish-week',
    kind: 'sale',
    title: '15% off all fish',
    blurb: 'Hake, Titus and Mullet — while the cold room is full.',
    emoji: '\u{1F41F}',
    discountPct: 15,
    skus: ['FSH-HKE', 'FSH-TTS', 'FSH-MLT'],
    endsOn: inDays(3),
  },
];

/** Live announcements for a store, soonest to end first — what is closing
 *  matters more than what was posted most recently. */
export function announcementsFor(storeId: string, today = new Date()): Announcement[] {
  return ANNOUNCEMENTS
    .filter((a) => !a.stores || a.stores.includes(storeId))
    .filter((a) => new Date(a.endsOn).getTime() >= today.setHours(0, 0, 0, 0))
    .sort((a, b) => +new Date(a.endsOn) - +new Date(b.endsOn));
}

/** Whole days left. 0 means it closes today, which is worth saying plainly
 *  rather than rendering as "in 0 days". */
export function daysLeft(iso: string, today = new Date()): number {
  const end = new Date(iso).setHours(23, 59, 59, 999);
  return Math.max(0, Math.ceil((end - today.getTime()) / 86_400_000) - 1);
}

/* ─────────── Shares a customer has asked to join ───────────
 * A request, not a reservation. Staff confirm on WhatsApp and take payment;
 * until then the slot is not theirs, and the app says so.
 */

export interface ShareRequest {
  id: string;
  announcementId: string;
  shares: number;
  createdAt: string;
  status: 'requested' | 'confirmed' | 'declined';
  /**
   * What was taken from the wallet when the request was made, if anything.
   *
   * A share can be asked for without paying — staff confirm and collect the
   * old way — or paid for up front. Both end in `requested`, because PAYING
   * IS NOT CONFIRMING: this device cannot see how many shares are really
   * left (sharesLeft is a constant that never decrements, see above), so a
   * payment can land on a share that filled an hour ago. The money is held
   * against the request until a person settles it.
   */
  paid?: number;
  /** The wallet entry the money came out of, so the two can be matched. */
  ledgerId?: string;
}

const KEY = 'fudfarmer_customer_shares';

const listeners = new Set<() => void>();
function emit(): void { listeners.forEach((l) => l()); }

export function subscribeShares(cb: () => void): () => void {
  listeners.add(cb);
  const off = storage.subscribeExternal(KEY, cb);
  return () => { listeners.delete(cb); off(); };
}

const EMPTY: ShareRequest[] = [];
let cachedRaw: string | null = null;
let cached: ShareRequest[] = EMPTY;

export function sharesSnapshot(): ShareRequest[] {
  try {
    const raw = storage.getItem(KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cached = raw ? (JSON.parse(raw) as ShareRequest[]) : EMPTY;
    }
    return cached;
  } catch { return EMPTY; }
}

export function serverSharesSnapshot(): ShareRequest[] { return EMPTY; }

export function requestShare(
  announcementId: string,
  shares: number,
  payment?: { paid: number; ledgerId: string }
): ShareRequest {
  const req: ShareRequest = {
    id: `sr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    announcementId,
    shares,
    createdAt: new Date().toISOString(),
    status: 'requested',
    ...(payment ?? {}),
  };
  try { storage.setItem(KEY, JSON.stringify([req, ...sharesSnapshot()])); } catch { /* noop */ }
  emit();
  return req;
}

export const requestedShares = (announcementId: string, all: ShareRequest[]): number =>
  all.filter((r) => r.announcementId === announcementId && r.status !== 'declined')
    .reduce((a, r) => a + r.shares, 0);
