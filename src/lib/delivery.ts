/**
 * What happens to an order after it is paid for.
 *
 * Until now, nothing did. The app took the money, wrote a receipt and showed
 * a tick, and that was the entire life of an order. Everything after the tap
 * — is it packed, has it left, when does it get here, is it waiting for me at
 * the shop — happened in the world with no trace in the app.
 *
 * That is the single biggest thing separating this from an ecommerce system.
 * People do not open a shopping app most often to buy; they open it to find
 * out where the thing they already bought has got to. A receipt archive
 * cannot answer that, and "paid" is not a state anyone is waiting on.
 *
 * So an order now has two independent states and the app says both:
 *
 *   PAYMENT  — Paid, On credit, Cancelled. Already modelled (`OrderState`).
 *   PROGRESS — placed, packing, moving, done. This file.
 *
 * They are separate on purpose. An order can be paid and not packed, packed
 * and not paid (credit), delivered and still owing. Collapsing them into one
 * status is how a shop ends up telling somebody their money arrived when
 * they asked where their fish is.
 *
 * ══════════════════════════════════════════════════════════════════════
 * THE PROGRESS BELOW IS SIMULATED FROM A CLOCK.
 *
 * Nothing on this device knows whether a bag has been packed or a rider has
 * set off. In production every stage change is a server event — staff mark
 * it packed, dispatch marks it out, the rider marks it delivered — and this
 * file becomes a reader of `order.stage` instead of a calculator of it.
 *
 * It is derived from elapsed time here so the screens that wait on it can be
 * built and seen working. The timings are invented. `STAGES_ARE_SIMULATED`
 * is exported so every screen that shows one can say so rather than
 * presenting a guess as a fact.
 * ══════════════════════════════════════════════════════════════════════
 */

import type { Mode } from './fulfilment';

export const STAGES_ARE_SIMULATED = true;

export type Stage = 'placed' | 'packing' | 'moving' | 'done';

export interface StageStep {
  key: Stage;
  /** What the customer is told. Different for the two modes — "out for
   *  delivery" and "ready to collect" are the same step in the shop's
   *  process and completely different news to the person waiting. */
  label: string;
  /** One line under it, present tense, saying what is happening now. */
  detail: string;
  /** Minutes after the order at which this step begins. PLACEHOLDER. */
  afterMin: number;
}

/**
 * Delivery. The last step is the only one the customer experiences as an
 * event; the two before it exist so that waiting has shape rather than being
 * a blank hour.
 */
const DELIVERY_PLAN: StageStep[] = [
  { key: 'placed', label: 'Order placed', detail: 'We have it. The shop is being told.', afterMin: 0 },
  { key: 'packing', label: 'Being packed', detail: 'Cut, weighed and bagged at the shop.', afterMin: 6 },
  { key: 'moving', label: 'Out for delivery', detail: 'On its way to you. Keep your phone near.', afterMin: 25 },
  { key: 'done', label: 'Delivered', detail: 'Handed over. Enjoy it.', afterMin: 75 },
];

/**
 * Pickup. The middle of this is identical and the end is not: the shop
 * finishing is the event, and what happens after that is up to the customer.
 *
 * `done` sits a day out rather than an hour. A collection the app marked as
 * collected twenty minutes after it was ready would be telling somebody they
 * had picked up a bag that is still on the counter. A day later it has
 * almost certainly happened, the order leaves the waiting list, and the
 * screens never claim a specific moment.
 */
const PICKUP_PLAN: StageStep[] = [
  { key: 'placed', label: 'Order placed', detail: 'We have it. The shop is being told.', afterMin: 0 },
  { key: 'packing', label: 'Being packed', detail: 'Cut, weighed and bagged at the shop.', afterMin: 6 },
  { key: 'moving', label: 'Ready to collect', detail: 'Waiting for you at the counter.', afterMin: 30 },
  { key: 'done', label: 'Collected', detail: 'Picked up. Enjoy it.', afterMin: 1_440 },
];

export function planFor(mode: Mode): StageStep[] {
  return mode === 'delivery' ? DELIVERY_PLAN : PICKUP_PLAN;
}

/** Minutes between the order and now, floored at zero. Negative happens on a
 *  server render, where the clock reads 0, and on a device whose own clock
 *  has been wound back. Either way the order has not started yet. */
function minutesSince(placedAt: string, now: number): number {
  return Math.max(0, (now - new Date(placedAt).getTime()) / 60_000);
}

export function stageOf(placedAt: string, mode: Mode, now: number): StageStep {
  const plan = planFor(mode);
  const mins = minutesSince(placedAt, now);
  let at = plan[0];
  for (const step of plan) if (mins >= step.afterMin) at = step;
  return at;
}

/** An order still worth watching: anything that has not finished. */
export function isLive(placedAt: string, mode: Mode, now: number): boolean {
  return stageOf(placedAt, mode, now).key !== 'done';
}

/**
 * How far through, 0 to 1.
 *
 * Measured against the step boundaries rather than the total, so the bar
 * moves at a steady-looking pace through steps of very different lengths —
 * six minutes of packing and fifty of driving should not render as one
 * flicker and one crawl.
 */
export function progressOf(placedAt: string, mode: Mode, now: number): number {
  const plan = planFor(mode);
  const mins = minutesSince(placedAt, now);
  const i = plan.findIndex((s) => s.key === stageOf(placedAt, mode, now).key);
  if (i >= plan.length - 1) return 1;
  const from = plan[i].afterMin;
  const to = plan[i + 1].afterMin;
  const within = to > from ? (mins - from) / (to - from) : 1;
  return Math.min(1, (i + Math.max(0, within)) / (plan.length - 1));
}

/** When the thing the customer is waiting for is expected: arrival for a
 *  delivery, ready-at for a pickup. Both are the `moving` step beginning,
 *  except for delivery where the arrival is the step ending. */
export function expectedAt(placedAt: string, mode: Mode): Date {
  const plan = planFor(mode);
  const target = mode === 'delivery' ? plan[3].afterMin : plan[2].afterMin;
  return new Date(new Date(placedAt).getTime() + target * 60_000);
}

const clockFmt = (d: Date): string =>
  d.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' });

/**
 * A window, never a moment.
 *
 * "Arrives at 2:35" is a promise about Lagos traffic that nobody can keep,
 * and the customer who reads it is standing at the gate at 2:34. A twenty
 * minute band is both more honest and less annoying.
 */
export function etaWindow(placedAt: string, mode: Mode): string {
  const at = expectedAt(placedAt, mode);
  const from = new Date(at.getTime() - 10 * 60_000);
  const to = new Date(at.getTime() + 10 * 60_000);
  return `${clockFmt(from)} – ${clockFmt(to)}`;
}

/**
 * The one line a waiting customer wants, phrased from where they are now.
 *
 * Past the expected window it stops counting and says so. A countdown that
 * has run out and keeps insisting the order arrives in minus four minutes is
 * how an app loses the benefit of the doubt.
 */
export function etaLine(placedAt: string, mode: Mode, now: number): string {
  const stage = stageOf(placedAt, mode, now);
  if (stage.key === 'done') return mode === 'delivery' ? 'Delivered' : 'Collected';

  const at = expectedAt(placedAt, mode);
  const minsOut = Math.round((at.getTime() - now) / 60_000);
  const verb = mode === 'delivery' ? 'Arrives' : 'Ready';

  if (minsOut <= 0) return mode === 'delivery' ? 'Arriving any moment' : 'Ready now';
  if (minsOut < 60) return `${verb} in about ${Math.max(1, minsOut)} min`;
  return `${verb} ${etaWindow(placedAt, mode)}`;
}
