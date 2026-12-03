/**
 * The prepaid wallet.
 *
 * Customers pay in advance and get TRADE PRICES on everything — the discount
 * is applied to unit prices, not held as bonus credit.
 *
 * Three rules this module exists to enforce:
 *
 *  1. IT IS A LEDGER, NOT A NUMBER. Every movement is an append-only entry
 *     with a running balance. A bare balance field is unreconcilable the
 *     first time someone disputes a deduction — and this is customer money
 *     held on account, so "we think it's ₦40k" is not an answer.
 *
 *  2. A PENDING TOP-UP IS NOT MONEY. Funds count only once staff confirm the
 *     transfer landed. Crediting on request would let anyone spend money they
 *     never sent.
 *
 *  3. THIS IS NOT CREDIT. The wallet is money FudFarmer OWES THE CUSTOMER.
 *     The CRM's credit book is money the customer OWES FUDFARMER. Opposite
 *     directions, opposite risk. They are never netted and never shown as one
 *     figure — see components/wallet.tsx.
 */

import { storage } from './storage';

export type LedgerKind = 'topup' | 'spend' | 'refund' | 'adjustment';

export interface LedgerEntry {
  id: string;
  kind: LedgerKind;
  /** Naira. Positive adds to the balance, negative takes from it. */
  amount: number;
  description: string;
  createdAt: string;
  /** Top-ups start 'pending' and only count once staff confirm receipt. */
  status: 'pending' | 'confirmed' | 'rejected';
  /** The transfer reference the customer quotes. */
  reference?: string;
  /** Running balance AFTER this entry — only meaningful for confirmed ones. */
  balanceAfter?: number;
}

const LEDGER_KEY = 'fudfarmer_customer_wallet';

const listeners = new Set<() => void>();
function emit(): void { listeners.forEach((l) => l()); }

export function subscribeWallet(cb: () => void): () => void {
  listeners.add(cb);
  const off = storage.subscribeExternal(LEDGER_KEY, cb);
  return () => { listeners.delete(cb); off(); };
}

const EMPTY: LedgerEntry[] = [];
let cachedRaw: string | null = null;
let cachedLedger: LedgerEntry[] = EMPTY;

/**
 * SEED. Remove with the rest of the demo data when a real server lands.
 *
 * Top-ups are deliberately pending until staff confirm the transfer, which
 * means a prototype wallet can never hold spendable money: nobody is there
 * to confirm anything. Without a seeded balance the in-app checkout path
 * cannot be used or shown at all, which is a poor reason for the headline
 * feature to look broken.
 *
 * Seeded as a confirmed top-up rather than a magic number, so it moves
 * through the same ledger every other entry does and the running balance
 * stays reconcilable.
 */
const SEED: LedgerEntry[] = [
  {
    id: 'wl-seed-topup',
    kind: 'topup',
    amount: 150_000,
    description: 'Wallet top-up',
    createdAt: new Date(Date.now() - 86_400_000 * 6).toISOString(),
    status: 'confirmed',
    reference: 'TOP-0001',
  },
];

export function walletSnapshot(): LedgerEntry[] {
  try {
    const raw = storage.getItem(LEDGER_KEY);
    if (raw === null) {
      storage.setItem(LEDGER_KEY, JSON.stringify(SEED));
      cachedRaw = JSON.stringify(SEED);
      cachedLedger = SEED;
      return cachedLedger;
    }
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedLedger = JSON.parse(raw) as LedgerEntry[];
    }
    return cachedLedger;
  } catch { return EMPTY; }
}

export function serverWalletSnapshot(): LedgerEntry[] { return EMPTY; }

function write(entries: LedgerEntry[]): void {
  try { storage.setItem(LEDGER_KEY, JSON.stringify(entries)); } catch { /* private mode */ }
  emit();
}

/** Spendable balance. Pending top-ups are deliberately excluded — money that
 *  has been announced but not received is not money. */
export function balanceOf(entries: LedgerEntry[]): number {
  return entries
    .filter((e) => e.status === 'confirmed')
    .reduce((a, e) => a + e.amount, 0);
}

/** What has been promised but not yet confirmed, shown separately so the
 *  customer can see their transfer is being processed rather than lost. */
export function pendingOf(entries: LedgerEntry[]): number {
  return entries
    .filter((e) => e.status === 'pending')
    .reduce((a, e) => a + e.amount, 0);
}

/** Raise a top-up. Creates a PENDING entry and the reference the customer
 *  puts on their transfer; staff confirm it in the CRM, which is what makes
 *  the money real. */
export function requestTopUp(amount: number): LedgerEntry {
  const entry: LedgerEntry = {
    id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'topup',
    amount,
    description: 'Wallet top-up',
    createdAt: new Date().toISOString(),
    status: 'pending',
    reference: `TOP-${String(Date.now()).slice(-4)}`,
  };
  write([entry, ...walletSnapshot()]);
  return entry;
}

/** Spend against the balance for an in-app order.
 *
 * Confirmed immediately and negative, unlike a top-up: a top-up is pending
 * because the money has only been *announced* until staff see the transfer
 * land, whereas a spend is money we are taking from a balance we already
 * hold. Nothing to wait for.
 *
 * Returns null when the balance will not cover it rather than writing a
 * negative balance. The caller is expected to have checked — this is the
 * backstop, because two taps on a slow screen is all it takes to spend the
 * same money twice.
 *
 * In a real build this is the server's decision, for exactly that reason:
 * a client that both checks the balance and writes the debit can be made to
 * do neither honestly.
 */
export function spend(amount: number, description: string): LedgerEntry | null {
  if (amount <= 0) return null;
  const entries = walletSnapshot();
  if (balanceOf(entries) < amount) return null;

  const entry: LedgerEntry = {
    id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'spend',
    amount: -amount,
    description,
    createdAt: new Date().toISOString(),
    status: 'confirmed',
  };
  write([entry, ...entries]);
  return entry;
}

/* ─────────── Where the money is sent ───────────
 *
 * PLACEHOLDER. These are NOT FudFarmer's real bank details — I don't have
 * them, and inventing plausible-looking account numbers in a payment flow is
 * how people send money into the void. Replace before anyone sees this, and
 * serve them from the backend rather than hardcoding them in a client bundle
 * that can never be corrected once installed.
 */
export const PAYMENT_DETAILS = {
  accountName: 'REPLACE — FudFarmer account name',
  accountNumber: 'REPLACE — account number',
  bank: 'REPLACE — bank',
  isPlaceholder: true,
};

/** Quick-pick top-up amounts, in naira. */
export const TOPUP_PRESETS = [25_000, 50_000, 100_000, 250_000];

/** Trade price for a wallet holder: the catalogue price less their tier's
 *  discount. Derived rather than stored as a second price per SKU, so the two
 *  can never drift apart. Rounded to ₦50 so shelf prices stay sane. */
export function tradePrice(price: number, discountPct: number): number {
  if (discountPct <= 0) return price;
  return Math.round((price * (1 - discountPct / 100)) / 50) * 50;
}

/* ─────────── Reading the ledger ───────────
 *
 * A wallet that only shows a balance and a list answers "how much have I
 * got" and nothing else. These two functions answer the questions people
 * actually bring to a wallet: where did it go, and am I putting in as much
 * as I take out.
 *
 * Both read the ledger that is already there. Nothing new is stored, and
 * nothing is inferred about the customer beyond what they themselves did.
 */

/** Money in and money out over the last 30 days. Pending top-ups are
 *  excluded: money staff have not confirmed is not money in. */
export function flowSince(entries: LedgerEntry[], days = 30, now = Date.now()): {
  in: number;
  out: number;
} {
  const from = now - days * 86_400_000;
  let moneyIn = 0;
  let moneyOut = 0;
  for (const e of entries) {
    if (e.status !== 'confirmed') continue;
    if (new Date(e.createdAt).getTime() < from) continue;
    if (e.amount > 0) moneyIn += e.amount;
    else moneyOut += -e.amount;
  }
  return { in: moneyIn, out: moneyOut };
}

/**
 * What the wallet actually paid for, biggest first.
 *
 * Grouped off the description's own prefix — "Wi-Fi · 1 day", "Order · 3
 * items", "Whole cow share · 1 share" — because that string is written at
 * the point of sale by the thing being sold, and is the only label the
 * ledger carries. A spend whose description has no separator falls into
 * its own group under its full text rather than into an "Other" bucket
 * that hides what it was.
 */
export function spendByKind(
  entries: LedgerEntry[],
  days = 30,
  now = Date.now()
): { label: string; total: number }[] {
  const from = now - days * 86_400_000;
  const groups = new Map<string, number>();
  for (const e of entries) {
    if (e.status !== 'confirmed' || e.amount >= 0) continue;
    if (new Date(e.createdAt).getTime() < from) continue;
    const label = e.description.split('·')[0].trim() || e.description;
    groups.set(label, (groups.get(label) ?? 0) + -e.amount);
  }
  return [...groups.entries()]
    .map(([label, total]) => ({ label, total }))
    .sort((a, b) => b.total - a.total);
}

/** Day buckets for the activity list, newest first. A flat list of forty
 *  rows gives no sense of when anything happened. */
export function byDay(entries: LedgerEntry[]): { day: string; entries: LedgerEntry[] }[] {
  const out: { day: string; entries: LedgerEntry[] }[] = [];
  for (const e of entries) {
    const day = e.createdAt.slice(0, 10);
    const last = out[out.length - 1];
    if (last && last.day === day) last.entries.push(e);
    else out.push({ day, entries: [e] });
  }
  return out;
}

/** "Today", "Yesterday", or the date. Relative labels only go two days
 *  back — "3 days ago" is work to decode, where a date is not. */
export function dayLabel(day: string, now = Date.now()): string {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const d = new Date(`${day}T12:00:00`);
  const diff = Math.round((today.getTime() - d.setHours(0, 0, 0, 0)) / 86_400_000);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return new Date(`${day}T12:00:00`).toLocaleDateString('en-NG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}
