/**
 * What the money actually bought.
 *
 * Purchases reach a customer by two routes and the app has to show both or it
 * is lying by omission:
 *
 *  1. PAID IN THE APP — the wallet is debited here, on the device. Until now
 *     that wrote a ledger line reading "Order · 3 items" and nothing else, so
 *     the one purchase the app is responsible for was the one it could not
 *     itemise.
 *
 *  2. PAID AT THE SHOP — cash, transfer or card, logged by staff in the CRM.
 *     These never touch the wallet ledger, so a wallet-only history would
 *     hide most of what a regular customer has ever bought.
 *
 * Both are projected to the same `CustomerOrder` shape, so the screen renders
 * one list and the breakdown looks the same wherever the money came from.
 *
 * In production the in-app order is a POST and both routes come back from
 * GET /me/orders. Writing it locally is the prototype's stand-in, and it is
 * deliberately written AFTER the wallet debit succeeds: an order record with
 * no money behind it is worse than no record.
 */

import { ordersFor } from './crm';
import { storage } from './storage';
import type { CustomerOrder, OrderLine } from './types';

const ORDERS_KEY = 'fudfarmer_customer_orders';

/** An order raised in the app. Carries the ledger entry it was paid with, so
 *  a wallet line can open its own breakdown and the two can never be matched
 *  up by guessing at amounts and timestamps. */
export interface LocalOrder extends CustomerOrder {
  ledgerId: string;
  /** Total taken off catalogue prices by the customer's tier. */
  saved: number;
  collectFrom?: string;
}

const listeners = new Set<() => void>();
function emit(): void { listeners.forEach((l) => l()); }

export function subscribeOrders(cb: () => void): () => void {
  listeners.add(cb);
  const off = storage.subscribeExternal(ORDERS_KEY, cb);
  return () => { listeners.delete(cb); off(); };
}

const EMPTY: LocalOrder[] = [];
let cachedRaw: string | null = null;
let cached: LocalOrder[] = EMPTY;

export function localOrdersSnapshot(): LocalOrder[] {
  try {
    const raw = storage.getItem(ORDERS_KEY);
    if (raw === null) return EMPTY;
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cached = JSON.parse(raw) as LocalOrder[];
    }
    return cached;
  } catch { return EMPTY; }
}

export function serverLocalOrdersSnapshot(): LocalOrder[] { return EMPTY; }

export interface NewOrderLine {
  name: string;
  sku?: string;
  quantity: number;
  uom: string;
  /** What they were actually charged per unit, after any tier discount. */
  unitPrice: number;
  /** The catalogue price, kept so the saving stays reconstructable later. */
  listPrice: number;
}

/**
 * Record an order paid from the wallet.
 *
 * The reference is `FF-` plus the tail of the timestamp, matching the shape
 * the CRM gives its own sales so a customer quoting one on WhatsApp does not
 * have to explain which kind of order it was.
 */
export function recordWalletOrder(args: {
  customerId: string;
  ledgerId: string;
  lines: NewOrderLine[];
  collectFrom?: string;
}): LocalOrder {
  const lines: OrderLine[] = args.lines.map((l) => ({
    name: l.name,
    sku: l.sku,
    quantity: l.quantity,
    uom: l.uom,
    unitPrice: l.unitPrice,
    lineTotal: l.unitPrice * l.quantity,
  }));
  const amount = lines.reduce((a, l) => a + l.lineTotal, 0);
  const saved = args.lines.reduce((a, l) => a + (l.listPrice - l.unitPrice) * l.quantity, 0);
  const now = Date.now();

  const order: LocalOrder = {
    id: `app-${now}`,
    reference: `FF-${String(now).slice(-4)}`,
    date: new Date(now).toISOString(),
    amount,
    amountPaid: amount,
    state: 'Paid',
    channel: 'App',
    lines,
    ledgerId: args.ledgerId,
    saved,
    collectFrom: args.collectFrom,
  };

  try {
    storage.setItem(ORDERS_KEY, JSON.stringify([order, ...localOrdersSnapshot()]));
  } catch { /* private mode — the wallet debit still stands */ }
  emit();
  return order;
}

/**
 * Everything the customer has bought, newest first.
 *
 * `local` is passed in rather than read here so the caller subscribes to the
 * store properly; a function that reads storage on every render would give
 * useSyncExternalStore a new array each time and spin.
 */
export function allOrders(customerId: string, local: LocalOrder[]): CustomerOrder[] {
  return [...local, ...ordersFor(customerId)].sort(
    (a, b) => +new Date(b.date) - +new Date(a.date)
  );
}

/** The order a wallet ledger entry paid for, if the app raised it. */
export function orderForLedger(ledgerId: string, local: LocalOrder[]): LocalOrder | undefined {
  return local.find((o) => o.ledgerId === ledgerId);
}

/**
 * What this customer buys, most often first.
 *
 * Matched on SKU, not name. The CRM records the full product name
 * ("Hake (Frozen Cut)") while the shelf uses the shop name ("Hake"), so a
 * name match silently returns nothing and the rail just never appears. The
 * SKU is the same on both sides and is the actual identity of the thing.
 *
 * Cancelled orders do not count. Someone who ordered goat once and cancelled
 * it did not buy goat, and a "you buy this often" rail that says otherwise
 * is the app telling them something they know to be false.
 *
 * Lifted out of the Buy again rail when the shopfront needed the same list:
 * two copies of this would drift on the cancelled-order rule within a month,
 * and that rule is the one that keeps the rail honest.
 */
export function frequentSkus(orders: CustomerOrder[]): { sku: string; times: number }[] {
  const counts = new Map<string, number>();
  for (const order of orders) {
    if (order.state === 'Cancelled') continue;
    for (const line of order.lines) {
      if (!line.sku) continue;
      counts.set(line.sku, (counts.get(line.sku) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([sku, times]) => ({ sku, times }));
}
