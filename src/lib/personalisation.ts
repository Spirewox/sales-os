/**
 * Details a customer chooses to tell us, and the consent that governs them.
 *
 * ── The rule this module exists to enforce ──
 * Nothing here is collected unless the customer switches it on, and switching
 * it off must be as easy as switching it on. Consent that cannot be withdrawn
 * in one tap is not consent.
 *
 * ── What we deliberately do NOT ask ──
 * The CRM stores `religion` on a customer and infers "Halal Preference" from
 * it. We ask for the DIETARY NEED directly instead. Religion is special-
 * category data under Nigeria's NDPA 2023 — a far higher bar to hold and a
 * real liability if leaked — and it is also a worse signal: plenty of people
 * want halal without being Muslim, and plenty of Muslims have no preference
 * about where they shop. Asking the question you actually need is both safer
 * and more accurate.
 *
 * The same logic rules out employment status, job type and marital status.
 * The CRM may infer those for segmentation; the app does not ask the customer
 * to confirm them, because none of them change what we can usefully do.
 */

import { storage } from './storage';

export type DietaryNeed = 'Halal' | 'No pork' | 'Pescatarian' | 'No preference';

export const DIETARY_NEEDS: DietaryNeed[] = ['Halal', 'No pork', 'Pescatarian', 'No preference'];

export type CookingFor = '1–2' | '3–4' | '5–8' | '9+';

export const COOKING_FOR: CookingFor[] = ['1–2', '3–4', '5–8', '9+'];

export interface PersonalDetails {
  /** How many people they usually cook for — drives quantity suggestions. */
  cookingFor?: CookingFor;
  dietary?: DietaryNeed;
  /** Products they want kept back when stock is short. */
  favourites?: string[];
  /** Day and month only. We never ask for a birth year: it is one of the
   *  strongest identifiers there is and we have no use for it. */
  birthday?: { day: number; month: number };
  /** For business accounts — what they do, which shapes pack sizes. */
  businessType?: string;
}

/**
 * Consent is PER PURPOSE, not one blanket switch.
 *
 * A single "I agree" covering personalisation, marketing and everything else
 * is not specific, and specificity is exactly what makes consent valid. It is
 * also bad business: plenty of people are happy to be personalised and
 * unwilling to be messaged.
 */
export interface Consent {
  /** Use my details to tailor what I see in the app. */
  personalisation: boolean;
  /** Send me offers and event invitations. */
  marketing: boolean;
  /** When each was last changed — an audit trail the customer can see. */
  updatedAt?: string;
}

export const DEFAULT_CONSENT: Consent = {
  // Both OFF until the customer turns them on. A pre-ticked box is not
  // consent freely given, and defaulting to on would make every figure in
  // the privacy screen a lie.
  personalisation: false,
  marketing: false,
};

const DETAILS_KEY = 'fudfarmer_customer_details';
const CONSENT_KEY = 'fudfarmer_customer_consent';

const listeners = new Set<() => void>();
function emit(): void { listeners.forEach((l) => l()); }

export function subscribePersonal(cb: () => void): () => void {
  listeners.add(cb);
  const offA = storage.subscribeExternal(DETAILS_KEY, cb);
  const offB = storage.subscribeExternal(CONSENT_KEY, cb);
  return () => { listeners.delete(cb); offA(); offB(); };
}

/* Details ------------------------------------------------------------- */

const EMPTY_DETAILS: PersonalDetails = {};
let dRaw: string | null = null;
let dCache: PersonalDetails = EMPTY_DETAILS;

export function detailsSnapshot(): PersonalDetails {
  try {
    const raw = storage.getItem(DETAILS_KEY);
    if (raw !== dRaw) {
      dRaw = raw;
      dCache = raw ? (JSON.parse(raw) as PersonalDetails) : EMPTY_DETAILS;
    }
    return dCache;
  } catch { return EMPTY_DETAILS; }
}

export function serverDetailsSnapshot(): PersonalDetails { return EMPTY_DETAILS; }

export function saveDetails(d: PersonalDetails): void {
  try { storage.setItem(DETAILS_KEY, JSON.stringify(d)); } catch { /* private mode */ }
  emit();
}

/* Consent ------------------------------------------------------------- */

let cRaw: string | null = null;
let cCache: Consent = DEFAULT_CONSENT;

export function consentSnapshot(): Consent {
  try {
    const raw = storage.getItem(CONSENT_KEY);
    if (raw !== cRaw) {
      cRaw = raw;
      cCache = raw ? { ...DEFAULT_CONSENT, ...(JSON.parse(raw) as Consent) } : DEFAULT_CONSENT;
    }
    return cCache;
  } catch { return DEFAULT_CONSENT; }
}

export function serverConsentSnapshot(): Consent { return DEFAULT_CONSENT; }

export function setConsent(next: Partial<Consent>): void {
  const merged: Consent = {
    ...consentSnapshot(),
    ...next,
    updatedAt: new Date().toISOString(),
  };
  try { storage.setItem(CONSENT_KEY, JSON.stringify(merged)); } catch { /* private mode */ }

  // Withdrawing personalisation consent must actually remove the data it
  // governed. Keeping it "just in case they come back" is precisely the
  // behaviour consent is meant to prevent.
  if (next.personalisation === false) {
    try { storage.removeItem(DETAILS_KEY); } catch { /* noop */ }
  }
  emit();
}

/** Erase everything the customer told us about themselves. Does not touch
 *  their order history, which is a record of transactions the business is
 *  required to keep. */
export function erasePersonalData(): void {
  try {
    storage.removeItem(DETAILS_KEY);
    storage.removeItem(CONSENT_KEY);
  } catch { /* noop */ }
  emit();
}

/* What we hold, for the privacy screen -------------------------------- */

export interface DataRow {
  what: string;
  why: string;
  /** 'given' = they told us. 'made' = created by using the service. */
  source: 'given' | 'made';
  optional: boolean;
}

export const DATA_WE_HOLD: DataRow[] = [
  { what: 'Your name and phone number', why: 'To find your account and reach you about an order', source: 'given', optional: false },
  { what: 'Your store', why: 'So we show you what that branch can actually supply', source: 'given', optional: false },
  { what: 'What you have bought', why: 'Your order history, receipts and what you owe', source: 'made', optional: false },
  { what: 'Your wallet and credit balances', why: 'To hold your money accurately and settle your account', source: 'made', optional: false },
  { what: 'How many you cook for', why: 'To suggest sensible quantities instead of guessing', source: 'given', optional: true },
  { what: 'Your dietary need', why: 'So we do not put things in front of you that you will not eat', source: 'given', optional: true },
  { what: 'Your birthday (day and month)', why: 'To send you something on the day', source: 'given', optional: true },
];
