/**
 * Paid Wi-Fi at the shops.
 *
 * ──────────────────────────────────────────────────────────────────────
 * THE COUNTDOWN IS A DISPLAY, NOT ENFORCEMENT. The Wi-Fi keeps working if
 * this app is force-quit, deleted, or the phone is flat. Real cutoff lives
 * on the router — RADIUS or the captive portal — and none of that is here.
 *
 * This file sells a pass and shows the time left on it. It must never imply
 * that tapping something in the app connects, disconnects, or extends the
 * actual network session, because a customer who believes that will blame
 * the app when the router does something else.
 *
 * THE SAME GOES FOR THE LOGIN. `mintLogin` below invents a username and
 * password on the phone. A credential the phone made up is not a credential
 * the router has ever heard of — in production the captive portal or RADIUS
 * server mints the voucher when the payment clears and hands it back with
 * the pass, and this function is replaced by that response. It is here so
 * the screens around it can be built and judged, and it is the first thing
 * that goes.
 * ──────────────────────────────────────────────────────────────────────
 *
 * Weekly and monthly are the hero rather than hourly. An hour is a thing you
 * buy while sitting in the shop; a month is a thing that counts down in your
 * pocket, which is the only version of this that gets anyone to open the app
 * on a day they are not buying food.
 */

import { storage } from './storage';

export interface Plan {
  id: string;
  label: string;
  /** How long it runs once bought. */
  hours: number;
  price: number;
  /** The one worth pushing, visually. */
  best?: boolean;
  blurb: string;
}

/**
 * PLACEHOLDER PRICING — invented. Confirm before launch. The shape matters
 * more than the figures: each longer pass has to be visibly better value per
 * day or the ladder gives nobody a reason to climb it.
 */
export const PLANS: Plan[] = [
  { id: 'h1', label: '1 hour', hours: 1, price: 300, blurb: 'While you shop' },
  { id: 'd1', label: '1 day', hours: 24, price: 1_000, blurb: 'In and out all day' },
  { id: 'w1', label: '1 week', hours: 24 * 7, price: 4_000, best: true, blurb: 'Works out at ₦570 a day' },
  { id: 'm1', label: '1 month', hours: 24 * 30, price: 12_000, blurb: 'Works out at ₦400 a day' },
];

export const PRICING_IS_PLACEHOLDER = true;

/**
 * What you actually type into the portal.
 *
 * One set per pass, never reused: a voucher that outlives the hour it was
 * sold for is a free network, and a voucher shared between two passes
 * cannot be cut off without cutting off both.
 */
export interface Login {
  username: string;
  password: string;
}

export interface Pass {
  id: string;
  planId: string;
  label: string;
  startedAt: string;
  /** When the NETWORK stops honouring it. We display this; we do not do it. */
  expiresAt: string;
  paid: number;
  /** Absent on passes written before logins existed. */
  login?: Login;
}

/** The network name as it appears in a phone's Wi-Fi list. */
export const SSID = 'FudFarmer';

/**
 * PLACEHOLDER — see the file header. The server mints the real one.
 *
 * The alphabet leaves out 0/O, 1/I/L and 5/S. These get read off a phone
 * screen and typed into a portal by someone standing in a shop, and every
 * one of those pairs is a support call. Short for the same reason.
 */
const SAFE = 'ABCDEFGHJKMNPQRTUVWXYZ2346789';

function token(n: number): string {
  let out = '';
  for (let i = 0; i < n; i += 1) out += SAFE[Math.floor(Math.random() * SAFE.length)];
  return out;
}

export function mintLogin(): Login {
  return { username: `ff${token(4)}`, password: token(6) };
}

/**
 * Whether the login still opens anything.
 *
 * Tied to the pass's own expiry rather than tracked separately: the login IS
 * the pass. When the time runs out the credential dies with it, which is why
 * an expired pass keeps showing its code struck through rather than hiding
 * it — someone looking at a code that no longer works needs to be told that,
 * not left wondering whether they typed it wrong.
 */
export function loginLive(p: Pass, now = Date.now()): boolean {
  return Boolean(p.login) && msLeft(p, now) > 0;
}

const KEY = 'fudfarmer_customer_wifi';

const listeners = new Set<() => void>();
function emit(): void { listeners.forEach((l) => l()); }

export function subscribePasses(cb: () => void): () => void {
  listeners.add(cb);
  const off = storage.subscribeExternal(KEY, cb);
  return () => { listeners.delete(cb); off(); };
}

const EMPTY: Pass[] = [];
let cachedRaw: string | null = null;
let cached: Pass[] = EMPTY;

export function passesSnapshot(): Pass[] {
  try {
    const raw = storage.getItem(KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cached = raw ? (JSON.parse(raw) as Pass[]) : EMPTY;
    }
    return cached;
  } catch { return EMPTY; }
}

export function serverPassesSnapshot(): Pass[] { return EMPTY; }

/** When a plan bought right now would run out. Used by the pay sheet so it
 *  can state the end time before the money moves, not after. */
export function expiryOf(plan: Plan, now = Date.now()): number {
  return now + plan.hours * 3_600_000;
}

/** The pass still running, if any. */
export function activePass(all: Pass[], now = Date.now()): Pass | undefined {
  return all.find((p) => new Date(p.expiresAt).getTime() > now);
}

/** Milliseconds left. Zero once it has run out. */
export function msLeft(p: Pass, now = Date.now()): number {
  return Math.max(0, new Date(p.expiresAt).getTime() - now);
}

/** Coarse on purpose: nobody needs seconds on a month-long pass, and a
 *  ticking second hand is a promise of precision the router is not keeping. */
export function timeLeft(p: Pass, now = Date.now()): string {
  const ms = msLeft(p, now);
  if (ms <= 0) return 'Expired';
  const mins = Math.floor(ms / 60_000);
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins % 60}m`;
  return `${mins}m`;
}

/** How far through the pass is, for a meter. */
export function fractionUsed(p: Pass, now = Date.now()): number {
  const total = new Date(p.expiresAt).getTime() - new Date(p.startedAt).getTime();
  if (total <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - msLeft(p, now) / total));
}

/**
 * Record a bought pass.
 *
 * The money is taken by the caller through the wallet, so this writes the
 * pass only after that succeeded — a pass with no payment behind it would
 * let someone show a countdown they never paid for.
 *
 * It starts immediately rather than on first connection, because the app
 * cannot see a connection. Starting it at purchase is the only claim this
 * side can actually make good on.
 */
export function recordPass(plan: Plan, paid: number): Pass {
  const now = Date.now();
  const pass: Pass = {
    id: `wf-${now}-${Math.random().toString(36).slice(2, 6)}`,
    planId: plan.id,
    label: plan.label,
    startedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + plan.hours * 3_600_000).toISOString(),
    paid,
    login: mintLogin(),
  };
  try { storage.setItem(KEY, JSON.stringify([pass, ...passesSnapshot()])); } catch { /* noop */ }
  emit();
  return pass;
}
