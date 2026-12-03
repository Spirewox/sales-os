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
import { type Stage, type StageStep, planFor, stageOf } from './delivery';
import type { Mode } from './fulfilment';
import { storage } from './storage';
import type { CustomerOrder, OrderLine } from './types';

const ORDERS_KEY = 'fudfarmer_customer_orders';

/**
 * Where an order was going, frozen at the moment it was placed.
 *
 * A COPY of the address, never its id. The address book is editable and
 * deletable; an order is a record of something that happened. If last
 * month's delivery pointed at an address the customer has since renamed to
 * "Old flat" and deleted, the receipt would quietly lose the one fact it
 * exists to hold.
 */
export interface OrderFulfilment {
  mode: Mode;
  /** What delivery was charged for this order, at that day's rate. */
  fee: number;
  /** Pickup only: the shop it was cut and bagged at. */
  collectFrom?: string;
  /** Delivery only. */
  address?: {
    label: string;
    line: string;
    landmark?: string;
    phone: string;
  };
}

/** An order raised in the app. Carries the ledger entry it was paid with, so
 *  a wallet line can open its own breakdown and the two can never be matched
 *  up by guessing at amounts and timestamps. */
export interface LocalOrder extends CustomerOrder {
  ledgerId: string;
  /** Total taken off catalogue prices by the customer's tier. */
  saved: number;
  /** Optional because orders written by earlier builds have no record of how
   *  they were fulfilled. `fulfilmentOf` fills the gap from `collectFrom`
   *  rather than letting those orders render blank. */
  fulfilment?: OrderFulfilment;
  /** Kept for orders written before `fulfilment` existed. New orders set it
   *  inside `fulfilment` and here, so nothing reading the old field breaks. */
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
 * Record an order the app took payment for.
 *
 * Named for the wallet until the checkout learned to take a card. The
 * `ledgerId` is still the wallet entry id when the wallet paid, and the
 * gateway's reference when it did not — which is why the wallet screen
 * looks orders up BY that id rather than assuming every order has one.
 *
 * The reference is `FF-` plus the tail of the timestamp, matching the shape
 * the CRM gives its own sales so a customer quoting one on WhatsApp does not
 * have to explain which kind of order it was.
 */
export function recordOrder(args: {
  customerId: string;
  ledgerId: string;
  lines: NewOrderLine[];
  fulfilment: OrderFulfilment;
}): LocalOrder {
  const lines: OrderLine[] = args.lines.map((l) => ({
    name: l.name,
    sku: l.sku,
    quantity: l.quantity,
    uom: l.uom,
    unitPrice: l.unitPrice,
    lineTotal: l.unitPrice * l.quantity,
  }));
  // The goods, then the delivery on top. Kept apart in the arithmetic so a
  // receipt can show what the food cost and what carrying it cost, which is
  // the first thing anybody checks on a delivery order.
  const goods = lines.reduce((a, l) => a + l.lineTotal, 0);
  const amount = goods + args.fulfilment.fee;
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
    fulfilment: args.fulfilment,
    collectFrom: args.fulfilment.collectFrom,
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

/**
 * How an order was fulfilled, for any order from any source.
 *
 * Three kinds of record have to answer the same question and none of them
 * stores it the same way:
 *
 *   App orders written now    → `fulfilment`, complete.
 *   App orders written before → a `collectFrom` and nothing else.
 *   CRM orders                → a `channel` ('Delivery', 'Walk-In', …) and
 *                               sometimes a `deliveryStatus`.
 *
 * One function reads all three so the screens never branch on where an order
 * came from. Where a field genuinely is not known it is left out rather than
 * guessed — a CRM delivery has an address somewhere in the CRM, but not in
 * anything projected to this device, and inventing one would be worse than
 * showing none.
 */
export function fulfilmentOf(order: CustomerOrder): OrderFulfilment {
  const local = order as LocalOrder;
  if (local.fulfilment) return local.fulfilment;
  if (local.collectFrom) return { mode: 'pickup', fee: 0, collectFrom: local.collectFrom };
  return {
    mode: order.channel === 'Delivery' ? 'delivery' : 'pickup',
    fee: 0,
  };
}

/** What the CRM's own wording means in the app's vocabulary. The CRM is the
 *  source of truth for these orders, so its status WINS over anything the
 *  clock would have derived. */
const CRM_STAGE: Record<string, Stage> = {
  'Pending Dispatch': 'packing',
  'In Transit': 'moving',
  Delivered: 'done',
};

export interface Track {
  mode: Mode;
  step: StageStep;
  plan: StageStep[];
  /** True when the stage was worked out from a clock rather than reported by
   *  anybody. Screens that show it say so. */
  simulated: boolean;
}

/**
 * Where an order has got to.
 *
 * `now` is passed in rather than read, because reading the wall clock while
 * rendering is both impure and silently stale — see lib/clock.ts.
 *
 * A cancelled order is not in progress and never finishes; it is shown as
 * done so it drops straight out of the waiting list, and the payment state
 * carries the news.
 */
export function trackOf(order: CustomerOrder, now: number): Track {
  const f = fulfilmentOf(order);
  const plan = planFor(f.mode);
  const done = plan[plan.length - 1];

  if (order.state === 'Cancelled') {
    return { mode: f.mode, step: done, plan, simulated: false };
  }

  const reported = order.deliveryStatus ? CRM_STAGE[order.deliveryStatus] : undefined;
  if (reported) {
    return {
      mode: f.mode,
      step: plan.find((s) => s.key === reported) ?? done,
      plan,
      simulated: false,
    };
  }

  // A CRM order with no delivery status was handled over the counter and is
  // finished by the time it reaches this device. Running it through the clock
  // would put a six-week-old walk-in sale back into "being packed".
  //
  // It also did not end the way a pickup ends. Nobody "collected" a walk-in
  // sale; they bought it and carried it out, and the word for that is not
  // the word for an order that waited on a counter.
  if (!(order as LocalOrder).fulfilment && !(order as LocalOrder).collectFrom) {
    const overTheCounter = order.channel === 'Walk-In';
    return {
      mode: f.mode,
      step: overTheCounter ? { ...done, label: 'Bought in store' } : done,
      plan,
      simulated: false,
    };
  }

  return { mode: f.mode, step: stageOf(order.date, f.mode, now), plan, simulated: true };
}

/** The orders somebody is currently waiting on, soonest-placed last so the
 *  one most likely to arrive next sits at the top. */
export function liveOrders(orders: CustomerOrder[], now: number): CustomerOrder[] {
  return orders.filter((o) => trackOf(o, now).step.key !== 'done');
}
