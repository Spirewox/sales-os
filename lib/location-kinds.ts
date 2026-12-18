import type { Hub } from '@/types';

/**
 * Every location picker is one of these (KITCHEN_INVENTORY_PLAN.md, "Location model"):
 * - stock: stock and finance pickers (inventory, transfers, sales and credit filters, customer
 *   location, users, suppliers). Include Kitchens.
 * - outlets: Outlet-only pickers (POS, RSP parent, manual sale location, fulfilling a request).
 *   A Kitchen is not an Outlet: it has no till and sells nothing over a counter.
 * - kitchens: where only a Kitchen makes sense (a Kitchen job's location, kitchen settings).
 */
export type LocationKind = 'stock' | 'outlets' | 'kitchens';

type Typed = Pick<Hub, 'locationType'>;

export const isKitchen = (h: Typed | null | undefined) => h?.locationType === 'kitchen';
export const isOutlet = (h: Typed | null | undefined) => !!h && !isKitchen(h);

export function outletsOnly<T extends Typed>(list: T[]): T[] {
  return list.filter(isOutlet);
}

/** Manual sales are recorded at an Outlet: someone who works only at a Kitchen has nowhere to record one. */
export function hasOutlet(list: Typed[]): boolean {
  return list.some(isOutlet);
}

export function kitchensOnly<T extends Typed>(list: T[]): T[] {
  return list.filter(isKitchen);
}

export function locationsFor<T extends Typed>(kind: LocationKind, list: T[]): T[] {
  if (kind === 'outlets') return outletsOnly(list);
  if (kind === 'kitchens') return kitchensOnly(list);
  return list;
}

/** "Hub", "RSP" or "Kitchen". */
export function locationTypeLabel(type: string | null | undefined): string {
  if (type === 'rsp') return 'RSP';
  if (type === 'kitchen') return 'Kitchen';
  return 'Hub';
}
