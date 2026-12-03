/**
 * Tier ladder.
 *
 * Derived ONLY from what the customer can see and verify — lifetime spend and
 * order count. The CRM's `deriveSegments()` also infers religion, employment
 * status, household size and income bracket; none of that belongs in a
 * customer-facing tier, so none of it is read here.
 *
 * The thresholds mirror the CRM's Value and Loyalty segment cutoffs, so a
 * customer's tier never contradicts how the business already classifies them.
 */

import { Tier } from './types';

export interface TierDef {
  key: Tier;
  label: string;
  /** Lifetime spend that qualifies, in naira. */
  minSpent: number;
  /** ...or this many lifetime orders. Either route qualifies. */
  minOrders: number;
  /** Off catalogue prices when paying from the prepaid wallet. */
  walletDiscountPct: number;
  /** Delivery costs this tier nothing, whatever the basket comes to.
   *
   *  The second thing a tier can be worth, after the wallet discount, and
   *  the one people actually notice: a ₦3,500 charge on a ₦6,000 order is
   *  more than half again, and it is the line that stops a small order
   *  being placed at all. Carried on the ladder rather than hardcoded at
   *  checkout so the rung that earns it is visible on the Rewards screen
   *  with everything else the rung is worth. */
  freeDelivery: boolean;
  /** The gift you receive on reaching this tier. Products are NOT gated by
   *  tier — every customer can buy the full in-store range. The tier changes
   *  what you are GIVEN, and what you pay when using the wallet. */
  gifts: string[];
}

/**
 * PLACEHOLDER ECONOMICS — the thresholds match the CRM's existing segment
 * cutoffs, but the wallet discounts and the free-delivery rung are invented.
 * Confirm with the business before launch; changing them is a one-line edit
 * per tier.
 *
 * Free delivery sits on the top rung only, deliberately. Giving it away
 * lower down is a real cost on every small order from a large part of the
 * customer base, and that is a decision the business takes, not one a
 * prototype should take for them by picking the generous option.
 */
export const TIERS: TierDef[] = [
  {
    key: 'Bronze',
    label: 'Bronze',
    minSpent: 0,
    minOrders: 0,
    // Everyone who pays from the wallet saves something. A 0% entry tier
    // would make "top up to unlock member prices" untrue for new customers.
    walletDiscountPct: 2,
    freeDelivery: false,
    gifts: ['A pack of seasoning cubes'],
  },
  {
    key: 'Silver',
    label: 'Silver',
    minSpent: 100_000,
    minOrders: 6,
    walletDiscountPct: 3,
    freeDelivery: false,
    gifts: ['1 litre of palm oil'],
  },
  {
    key: 'Gold',
    label: 'Gold',
    minSpent: 500_000,
    minOrders: 16,
    walletDiscountPct: 5,
    freeDelivery: false,
    // NOTE: the suya seasoning size came through as "2.5g", which would be a
    // pinch. Written as a pack until the real size is confirmed.
    gifts: ['A wooden chopping board', 'A pack of suya seasoning'],
  },
  {
    key: 'Platinum',
    label: 'Platinum',
    minSpent: 1_000_000,
    minOrders: 0,
    walletDiscountPct: 7,
    freeDelivery: true,
    gifts: ['1.5 litres of honey', 'A wooden chopping board', 'A pack of suya seasoning'],
  },
];

export const TIER_OF: Record<Tier, TierDef> = TIERS.reduce((acc, t) => {
  acc[t.key] = t;
  return acc;
}, {} as Record<Tier, TierDef>);

/** Highest tier the customer qualifies for. Spend OR order count — whichever
 *  gets them further, so a high-frequency small buyer isn't penalised. */
export function deriveTier(totalSpent: number, totalOrders: number): Tier {
  let tier: Tier = 'Bronze';
  for (const t of TIERS) {
    const bySpend = t.minSpent > 0 && totalSpent >= t.minSpent;
    const byOrders = t.minOrders > 0 && totalOrders >= t.minOrders;
    if (bySpend || byOrders) tier = t.key;
  }
  return tier;
}

/** The next rung up, and how far off it is — drives the progress strip. */
export function tierProgress(totalSpent: number, totalOrders: number): {
  current: TierDef;
  next: TierDef | null;
  /** 0–1 along the way to `next`. 1 when already at the top. */
  fraction: number;
  /** Shortest honest route to the next tier. */
  remaining: { spend: number; orders: number } | null;
} {
  const current = TIER_OF[deriveTier(totalSpent, totalOrders)];
  const next = TIERS[TIERS.findIndex((t) => t.key === current.key) + 1] ?? null;
  if (!next) return { current, next: null, fraction: 1, remaining: null };

  const spendGap = Math.max(0, next.minSpent - totalSpent);
  const orderGap = next.minOrders > 0 ? Math.max(0, next.minOrders - totalOrders) : Infinity;

  // Progress along whichever route they're furthest along.
  const spendFrac = next.minSpent > 0 ? totalSpent / next.minSpent : 0;
  const orderFrac = next.minOrders > 0 ? totalOrders / next.minOrders : 0;
  const fraction = Math.min(1, Math.max(spendFrac, orderFrac));

  return {
    current,
    next,
    fraction,
    remaining: { spend: spendGap, orders: Number.isFinite(orderGap) ? orderGap : 0 },
  };
}
