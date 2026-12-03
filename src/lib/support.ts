/**
 * Complaints and enquiries.
 *
 * These map onto the CRM's existing Interactions module rather than inventing
 * a parallel inbox:
 *
 *   complaint / suggestion / praise  →  CRM Feedback  (FeedbackType)
 *   question                         →  CRM Enquiry   (EnquiryCategory)
 *
 * ── What the customer never sees ──
 * The CRM also stores `sentiment` and `priority` on feedback. Both are our
 * internal read of them: one labels their mood, the other says how far up the
 * queue we put them. Showing a customer that we tagged their complaint
 * "Negative, Low priority" would be worse than saying nothing at all.
 *
 * What they DO see is status and our reply — because a complaint that
 * disappears into a void is how a customer stops complaining and starts
 * leaving.
 */

import { storage } from './storage';

export type MessageKind = 'Complaint' | 'Question' | 'Suggestion' | 'Praise';

/** Mirrors the CRM's EnquiryCategory, plus the delivery/quality reasons a
 *  food business actually hears. */
export type Topic =
  | 'An order' | 'Product quality' | 'Delivery' | 'Pricing'
  | 'Payment or wallet' | 'Credit account' | 'Something else';

export const TOPICS: Topic[] = [
  'An order', 'Product quality', 'Delivery', 'Pricing',
  'Payment or wallet', 'Credit account', 'Something else',
];

export const KINDS: { key: MessageKind; label: string; blurb: string; emoji: string }[] = [
  { key: 'Complaint', label: 'Something went wrong', blurb: 'A problem with an order, a product or a payment', emoji: '\u{1F615}' },
  { key: 'Question', label: 'I have a question', blurb: 'Prices, stock, delivery, your account', emoji: '\u{1F4AC}' },
  { key: 'Suggestion', label: 'A suggestion', blurb: 'Something you would like us to do differently', emoji: '\u{1F4A1}' },
  { key: 'Praise', label: 'Something good', blurb: 'Tell us what worked — we pass it on', emoji: '\u{1F60A}' },
];

export interface SupportMessage {
  id: string;
  kind: MessageKind;
  topic: Topic;
  body: string;
  /** The order this is about, when they attached one. */
  orderRef?: string;
  createdAt: string;
  /** Mirrors the CRM's Open/Resolved. 'Seen' is a deliberate middle state:
   *  it tells the customer a human has it, without claiming it is fixed. */
  status: 'Sent' | 'Seen' | 'Resolved';
  /** What staff wrote back — the CRM's resolutionNote / resolution. */
  reply?: string;
  repliedAt?: string;
}

const KEY = 'fudfarmer_customer_support';

const listeners = new Set<() => void>();
function emit(): void { listeners.forEach((l) => l()); }

export function subscribeSupport(cb: () => void): () => void {
  listeners.add(cb);
  const off = storage.subscribeExternal(KEY, cb);
  return () => { listeners.delete(cb); off(); };
}

const EMPTY: SupportMessage[] = [];
let cachedRaw: string | null = null;
let cached: SupportMessage[] = EMPTY;

export function supportSnapshot(): SupportMessage[] {
  try {
    const raw = storage.getItem(KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cached = raw ? (JSON.parse(raw) as SupportMessage[]) : EMPTY;
    }
    return cached;
  } catch { return EMPTY; }
}

export function serverSupportSnapshot(): SupportMessage[] { return EMPTY; }

export function raiseMessage(
  kind: MessageKind, topic: Topic, body: string, orderRef?: string,
): SupportMessage {
  const msg: SupportMessage = {
    id: `sm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind, topic, body: body.trim(), orderRef,
    createdAt: new Date().toISOString(),
    status: 'Sent',
  };
  try { storage.setItem(KEY, JSON.stringify([msg, ...supportSnapshot()])); } catch { /* noop */ }
  emit();
  return msg;
}

export const openCount = (all: SupportMessage[]): number =>
  all.filter((m) => m.status !== 'Resolved').length;

/**
 * Which CRM record this becomes. Kept here so the mapping is written down in
 * one place rather than rediscovered by whoever builds the endpoint.
 *
 *   Question → Enquiry (subject, message, category)
 *   everything else → Feedback (type, content)
 */
export function crmTarget(kind: MessageKind): 'Enquiry' | 'Feedback' {
  return kind === 'Question' ? 'Enquiry' : 'Feedback';
}
