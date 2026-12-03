/**
 * The kitchen — prepared food, as its own vertical.
 *
 * The 'Ready' tile used to drop you into the fresh shop, where ready meals
 * are not a shelf (see catalog.ts: 'Ready meals' is deliberately outside the
 * nineteen). The two meals that exist were therefore reachable only by
 * typing their name into search. A launcher tile that lands on a screen not
 * containing the thing it advertises is worse than no tile.
 *
 * ──────────────────────────────────────────────────────────────────────
 * A MEAL IS COOKED SOMEWHERE AND COLLECTED THERE. That is the one rule this
 * file exists to hold. A bag of frozen fish can be moved between shops
 * overnight; a plate of amala cannot. So the kitchen is tied to the store
 * that cooks it, and the screen says which store that is rather than
 * quietly showing an empty menu to everyone standing in the wrong one.
 * ──────────────────────────────────────────────────────────────────────
 *
 * Nothing here tells a kitchen that an order exists. Adding a meal puts it
 * in the same basket as everything else and the collection happens the same
 * way — there is no prep queue, no ticket, and no "cooking now" state,
 * because the frontend cannot know any of those.
 */

import { PRODUCTS, STORE_OF, type Product, type Store } from './catalog';

/** Every prepared dish, whatever shop cooks it. */
export const MENU: Product[] = PRODUCTS.filter((p) => p.category === 'Ready meals');

/**
 * PLACEHOLDER — invented, confirm with the business. Shown as an estimate
 * and worded as one; a figure stated flatly becomes a promise the kitchen
 * never made.
 */
export const PREP_MINUTES = 25;
export const PREP_IS_PLACEHOLDER = true;

/** The shops with a kitchen behind them, in the order the business lists. */
export function kitchens(): Store[] {
  const ids = new Set<string>();
  for (const m of MENU) for (const id of m.stores ?? []) ids.add(id);
  return [...ids].map((id) => STORE_OF[id]).filter(Boolean);
}

/** What this shop can actually cook for you today. */
export function menuAt(storeId: string): Product[] {
  return MENU.filter((m) => !m.stores || m.stores.includes(storeId));
}

/** True when the shop you collect from does not cook. */
export function cooksHere(storeId: string): boolean {
  return menuAt(storeId).length > 0;
}

/**
 * Meals this shop cannot do, so the screen can show the range and be honest
 * about it rather than pretending the menu is two items shorter than it is.
 *
 * Someone who hears about the amala from a friend and finds an empty kitchen
 * concludes the app is broken. Someone who sees it greyed out with the name
 * of the shop that cooks it has learnt something true.
 */
export function elsewhere(storeId: string): { item: Product; at: Store[] }[] {
  return MENU.filter((m) => m.stores && !m.stores.includes(storeId)).map((item) => ({
    item,
    at: (item.stores ?? []).map((id) => STORE_OF[id]).filter(Boolean),
  }));
}
