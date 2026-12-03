/**
 * Claiming an account.
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │  THE OTP HERE IS A MOCK. It is generated in the browser and shown    │
 * │  on screen. It proves nothing. Before a single real customer uses    │
 * │  this app, `requestCode` and `verifyCode` must be replaced with      │
 * │  server calls that send a real SMS (Termii / Africa's Talking) and   │
 * │  verify it server-side.                                              │
 * │                                                                      │
 * │  Until then, anyone who types a phone number can read that           │
 * │  customer's purchase history and debts.                              │
 * └──────────────────────────────────────────────────────────────────────┘
 *
 * The RULES below are not mock, and the server must keep every one of them:
 *
 *  1. Identical response whether or not the number is on file. Otherwise the
 *     claim screen tells a stranger who buys from FudFarmer.
 *  2. Codes expire (5 min) and attempts are capped (5), per number.
 *  3. A number with no matching profile still verifies by OTP, then goes to a
 *     staff review queue. Fuzzy matching on name or business NEVER auto-links
 *     — knowing a competitor's business name would otherwise be enough to
 *     read their account.
 */

import { storage } from './storage';
import { ClaimResult, Session, MatchRequest, Registration, CustomerProfile } from './types';
import { findByPhone, normalisePhone, registerCustomer } from './crm';

const SESSION_KEY = 'fudfarmer_customer_session';
const MATCH_KEY = 'fudfarmer_customer_match_requests';

const CODE_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
/** Smallest gap between code requests for one number. */
const RESEND_COOLDOWN_MS = 30 * 1000;

interface PendingCode {
  phone: string;
  code: string;
  issuedAt: number;
  attempts: number;
}

/** In-memory only: a real implementation never lets the client hold the code. */
let pending: PendingCode | null = null;

export interface CodeRequest {
  ok: boolean;
  /** Seconds to wait before another code can be sent. */
  retryAfter?: number;
  /** MOCK ONLY — the code, so the prototype is usable. Never ship this. */
  devCode?: string;
}

export function requestCode(phone: string): CodeRequest {
  const n = normalisePhone(phone);
  const now = Date.now();

  if (pending && pending.phone === n && now - pending.issuedAt < RESEND_COOLDOWN_MS) {
    return {
      ok: false,
      retryAfter: Math.ceil((RESEND_COOLDOWN_MS - (now - pending.issuedAt)) / 1000),
    };
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  pending = { phone: n, code, issuedAt: now, attempts: 0 };

  // A real server sends an SMS here and returns nothing but { ok: true }.
  // The response is identical whether or not the number matches a customer.
  return { ok: true, devCode: code };
}

/**
 * @param opts.signIn  Default true: a matched number is signed straight in,
 *   which is what the returning path wants. The REGISTER path passes false —
 *   otherwise this side effect lands the person in an account before they
 *   have picked a store and before we have explained that we already knew
 *   them, which reads like the app guessed.
 */
export function verifyCode(phone: string, code: string, opts?: { signIn?: boolean }): ClaimResult {
  const n = normalisePhone(phone);
  const now = Date.now();

  if (!pending || pending.phone !== n) return { outcome: 'bad_code' };
  if (now - pending.issuedAt > CODE_TTL_MS) { pending = null; return { outcome: 'bad_code' }; }
  if (pending.attempts >= MAX_ATTEMPTS) { pending = null; return { outcome: 'locked' }; }

  if (pending.code !== code.trim()) {
    pending.attempts += 1;
    return pending.attempts >= MAX_ATTEMPTS ? { outcome: 'locked' } : { outcome: 'bad_code' };
  }

  pending = null;

  // The number is proven. Now — and only now — do we look for a profile.
  const profile = findByPhone(n);

  if (!profile) {
    // No match. They may well be a real customer whose number we hold
    // wrongly, so we collect their details for a human rather than turning
    // them away — and rather than guessing, which would be a way in to
    // someone else's account. We never show them candidate profiles.
    return {
      outcome: 'review',
      message: 'Your number is verified. Tell us who you are and we’ll match it to your records.',
    };
  }

  // The number is known. The register path stops here and finishes through
  // completeRegistration, so it can collect a store and say what happened.
  if (opts?.signIn === false) return { outcome: 'linked' };

  const session: Session = {
    customerId: profile.id,
    phone: n,
    claimedAt: new Date().toISOString(),
    // Stands in for a server-issued token. A real token is signed server-side
    // and every request derives the customer from it, never from the client.
    token: `mock-${profile.id}-${now}`,
  };
  saveSession(session);
  return { outcome: 'linked', session };
}

/* ─────────── Session ─────────── */

export function saveSession(s: Session): void {
  try { storage.setItem(SESSION_KEY, JSON.stringify(s)); } catch { /* private mode */ }
  emit();
}

export function clearSession(): void {
  try { storage.removeItem(SESSION_KEY); } catch { /* noop */ }
  emit();
}

/* ─────────── Registering a new customer ───────────
 *
 * "Am I new or returning?" is a ROUTING HINT, not a fact. People forget they
 * ever bought, or bought under a spouse's name, or used this number once two
 * years ago. So the register path still checks the number against the CRM
 * after the OTP: if it matches, we link them to the record they already have
 * instead of creating a second one.
 *
 * Getting this wrong is expensive and silent — duplicate customers fracture
 * spend history, which means a wrong tier, lost rewards and a credit record
 * that doesn't add up.
 */

export interface RegisterResult {
  /** True when the number turned out to belong to an existing customer and
   *  we linked that record rather than creating a new one. */
  matchedExisting: boolean;
  profile: CustomerProfile;
  session: Session;
}

export function completeRegistration(r: Registration): RegisterResult {
  const n = normalisePhone(r.phone);
  const existing = findByPhone(n);
  const profile = existing ?? registerCustomer({ ...r, phone: n });

  const session: Session = {
    customerId: profile.id,
    phone: n,
    claimedAt: new Date().toISOString(),
    token: `mock-${profile.id}-${Date.now()}`,
  };
  saveSession(session);
  return { matchedExisting: Boolean(existing), profile, session };
}

/* ─────────── Session as an external store ───────────
 * The session store is external to React, so the UI subscribes to it via
 * useSyncExternalStore rather than copying it into state inside an effect.
 * Two things fall out for free: no cascading render on mount, and signing out
 * in one tab signs out the others (the `storage` event).
 */

const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((l) => l());
}

export function subscribeSession(cb: () => void): () => void {
  listeners.add(cb);
  const off = storage.subscribeExternal(SESSION_KEY, cb);
  return () => { listeners.delete(cb); off(); };
}

// getSnapshot must return a STABLE reference or React re-renders forever,
// so the parsed session is cached against the raw string it came from.
let cachedRaw: string | null = null;
let cachedSession: Session | null = null;

export function sessionSnapshot(): Session | null {
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedSession = raw ? (JSON.parse(raw) as Session) : null;
    }
    return cachedSession;
  } catch { return null; }
}

/** `undefined` means "not known yet" — a server render has no storage, so the
 *  pre-hydration HTML shows a neutral splash instead of flashing the claim
 *  screen at someone who is already signed in. */
export function serverSessionSnapshot(): Session | null | undefined {
  return undefined;
}

/* ─────────── Profile-match queue ───────────
 * Written here, resolved by staff in the CRM. Nothing in this queue grants
 * access: a request sits pending until a human links it.
 */

export function submitMatchRequest(
  phone: string, statedName: string, statedBusiness?: string, storeId?: string,
): void {
  const req: MatchRequest = {
    id: `match-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    phone,
    statedName,
    statedBusiness,
    storeId,
    createdAt: new Date().toISOString(),
    status: 'pending',
  };
  try {
    const all = listMatchRequests();
    all.unshift(req);
    storage.setItem(MATCH_KEY, JSON.stringify(all));
  } catch { /* noop */ }
}

export function listMatchRequests(): MatchRequest[] {
  try {
    const raw = storage.getItem(MATCH_KEY);
    return raw ? (JSON.parse(raw) as MatchRequest[]) : [];
  } catch { return []; }
}
