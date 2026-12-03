/**
 * What a customer's own orders say about them.
 *
 * Everything here is derived from orders they placed — no inference about who
 * they are, only arithmetic on what they bought. That distinction is the whole
 * reason this is safe to show them: it is their receipts, added up.
 *
 * Cancelled orders are excluded throughout. Counting a cancelled order in
 * someone's "total spent" is the kind of error that makes a customer stop
 * trusting every other number on the screen.
 */

import { CustomerOrder } from './types';

export interface ProductTally {
  name: string;
  sku?: string;
  /** Times it appeared on an order. */
  times: number;
  quantity: number;
  unit: string;
  spent: number;
}

export interface Behaviour {
  totalOrders: number;
  totalSpent: number;
  averageOrder: number;
  lastPurchase?: string;
  /** Days since the last order. */
  daysSince?: number;
  /** Typical gap between orders, in days. Undefined with fewer than 2. */
  cadenceDays?: number;
  /** Most-ordered items, most frequent first. */
  favourites: ProductTally[];
  /** Spend by month, oldest first — for the little bar strip. */
  byMonth: { label: string; spent: number }[];
  /** Spend in the last 30 days vs the 30 before that. */
  trend?: { recent: number; previous: number; changePct: number };
}

const DAY = 86_400_000;

export function analyse(orders: CustomerOrder[]): Behaviour {
  // A cancelled order is not a purchase.
  const real = orders.filter((o) => o.state !== 'Cancelled');

  const totalSpent = real.reduce((a, o) => a + o.amount, 0);
  const totalOrders = real.length;
  const averageOrder = totalOrders > 0 ? Math.round(totalSpent / totalOrders) : 0;

  const dates = real.map((o) => new Date(o.date).getTime()).sort((a, b) => a - b);
  const last = dates[dates.length - 1];
  // Anchored to the newest order rather than today: the seed data runs to a
  // fixed point, and "412 days since your last order" would be nonsense.
  const anchor = last ?? Date.now();

  let cadenceDays: number | undefined;
  if (dates.length >= 2) {
    const gaps = dates.slice(1).map((d, i) => (d - dates[i]) / DAY);
    cadenceDays = Math.round(gaps.reduce((a, g) => a + g, 0) / gaps.length);
  }

  // Favourites: how often an item shows up, not just how much it cost. A
  // customer's "usual" is the thing they reach for, not the priciest line.
  const tally = new Map<string, ProductTally>();
  for (const o of real) {
    for (const l of o.lines) {
      const key = l.sku ?? l.name;
      const hit = tally.get(key);
      if (hit) {
        hit.times += 1;
        hit.quantity += l.quantity;
        hit.spent += l.lineTotal;
      } else {
        tally.set(key, {
          name: l.name, sku: l.sku, times: 1,
          quantity: l.quantity, unit: l.uom, spent: l.lineTotal,
        });
      }
    }
  }
  const favourites = [...tally.values()].sort((a, b) => b.times - a.times || b.spent - a.spent);

  const months = new Map<string, number>();
  for (const o of real) {
    const d = new Date(o.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    months.set(key, (months.get(key) ?? 0) + o.amount);
  }
  const byMonth = [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([key, spent]) => ({
      label: new Date(`${key}-01`).toLocaleDateString('en-NG', { month: 'short' }),
      spent,
    }));

  const recent = real
    .filter((o) => anchor - new Date(o.date).getTime() <= 30 * DAY)
    .reduce((a, o) => a + o.amount, 0);
  const previous = real
    .filter((o) => {
      const age = anchor - new Date(o.date).getTime();
      return age > 30 * DAY && age <= 60 * DAY;
    })
    .reduce((a, o) => a + o.amount, 0);

  return {
    totalOrders,
    totalSpent,
    averageOrder,
    lastPurchase: last ? new Date(last).toISOString().slice(0, 10) : undefined,
    daysSince: last ? Math.round((anchor - last) / DAY) : undefined,
    cadenceDays,
    favourites,
    byMonth,
    // A change from zero is not a percentage — showing "+∞%" or "+100%" off a
    // zero base would be meaningless.
    trend: previous > 0
      ? { recent, previous, changePct: Math.round(((recent - previous) / previous) * 100) }
      : undefined,
  };
}
