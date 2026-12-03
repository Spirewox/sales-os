/**
 * Credit repayments the customer says they have sent.
 *
 * Same discipline as a wallet top-up: declaring a payment is not making one.
 * A repayment sits PENDING until staff match the transfer and confirm it in
 * the CRM, and until then it does NOT reduce the balance owed.
 *
 * Showing a debt as cleared on the customer's say-so would put the app and
 * the books in disagreement — and the books are what the business runs on.
 */

import { storage } from './storage';

export interface RepaymentRequest {
  id: string;
  /** The credit record this is against. */
  creditId: string;
  amount: number;
  /** What the customer puts on the transfer so staff can match it. */
  reference: string;
  createdAt: string;
  status: 'pending' | 'confirmed' | 'rejected';
}

const KEY = 'fudfarmer_customer_repayments';

const listeners = new Set<() => void>();
function emit(): void { listeners.forEach((l) => l()); }

export function subscribeRepayments(cb: () => void): () => void {
  listeners.add(cb);
  const off = storage.subscribeExternal(KEY, cb);
  return () => { listeners.delete(cb); off(); };
}

const EMPTY: RepaymentRequest[] = [];
let cachedRaw: string | null = null;
let cached: RepaymentRequest[] = EMPTY;

export function repaymentsSnapshot(): RepaymentRequest[] {
  try {
    const raw = storage.getItem(KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cached = raw ? (JSON.parse(raw) as RepaymentRequest[]) : EMPTY;
    }
    return cached;
  } catch { return EMPTY; }
}

export function serverRepaymentsSnapshot(): RepaymentRequest[] { return EMPTY; }

/** Raise a repayment. Returns the reference the customer must quote. */
export function requestRepayment(creditId: string, amount: number): RepaymentRequest {
  const req: RepaymentRequest = {
    id: `rp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    creditId,
    amount,
    // Carries the credit record's own id so staff can match the transfer to
    // the right debt without asking.
    reference: `PAY-${creditId.replace(/\D/g, '')}-${String(Date.now()).slice(-3)}`,
    createdAt: new Date().toISOString(),
    status: 'pending',
  };
  try {
    storage.setItem(KEY, JSON.stringify([req, ...repaymentsSnapshot()]));
  } catch { /* private mode */ }
  // Without this the write is invisible to the screen that just made it.
  emit();
  return req;
}

/** Total declared-but-unconfirmed against one credit record. */
export function pendingFor(creditId: string, all: RepaymentRequest[]): number {
  return all
    .filter((r) => r.creditId === creditId && r.status === 'pending')
    .reduce((a, r) => a + r.amount, 0);
}
