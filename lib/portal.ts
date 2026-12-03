/**
 * The supplier portal's rules: what a portal response may never hold, how shared products are split between
 * suppliers, how a supplier's price compares, and invite links. Pure (no `@/types` runtime imports) so `npm test`
 * can load it. Design: docs/superpowers/specs/2026-12-03-supplier-partners-design.md, stage 2.
 */
import type { PriceComparisonPosition } from './portal-types';

export * from './portal-types';

/**
 * Fields that never appear in any portal response, at any depth: customers, prices charged, our costs and profit,
 * staff names, and internal issue text. Responses are built from allow-lists; this is the safety net the tests use.
 */
export const PORTAL_FORBIDDEN_KEYS: readonly string[] = [
  'customer', 'customer_id', 'customerId', 'customer_name', 'customerName', 'customer_phone', 'amount',
  'amount_paid', 'profit', 'profit_amount', 'profitAmount', 'margin', 'avg_unit_cost', 'unit_cost', 'unitCost',
  'cost', 'agent', 'agent_name', 'agentName', 'reported_by', 'reported_by_name', 'resolved_by', 'recordedBy',
  'description', 'resolution_note', 'discount', 'rating', 'notes', 'total_spend', 'payment_terms',
];

/** Extra fields a pay-up-front supplier's response must not hold: they know what we paid, so sales value shows our profit. */
export const UPFRONT_FORBIDDEN_KEYS: readonly string[] = ['salesValue', 'revenue', 'earned', 'shelfPrice'];

function walk(value: unknown, keys: readonly string[], path: string, out: string[]): void {
  if (Array.isArray(value)) {
    value.forEach((v, i) => walk(v, keys, path ? `${path}.${i}` : String(i), out));
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const here = path ? `${path}.${k}` : k;
    if (keys.includes(k) && v !== undefined) out.push(here);
    else walk(v, keys, here, out);
  }
}

/** Dotted paths of every forbidden field in a portal response, such as 'rows.0.customer'. */
export function findForbiddenKeys(value: unknown, path = ''): string[] {
  const out: string[] = [];
  walk(value, PORTAL_FORBIDDEN_KEYS, path, out);
  return out;
}

/** Dotted paths of sales money in a response meant for a pay-up-front supplier. */
export function upfrontSafe(value: unknown): string[] {
  const out: string[] = [];
  walk(value, UPFRONT_FORBIDDEN_KEYS, '', out);
  return out;
}

export type PriceComparison = { own: number; lowestOther: number | null; lowestSupplier?: string; position: PriceComparisonPosition };

/** The other supplier with the lowest price; the first of equal prices. */
export function cheapestOther(others: { price: number; supplier: string }[]): { price: number; supplier: string } | null {
  return others.filter((o) => Number.isFinite(o.price) && o.price > 0).reduce<{ price: number; supplier: string } | null>((m, o) => (!m || o.price < m.price ? o : m), null);
}

/** The supplier's price against the lowest another supplier gives us; a difference under ₦1 counts as the same. */
export function priceComparison(own: number, others: number[]): PriceComparison {
  const valid = others.filter((n) => Number.isFinite(n) && n > 0);
  if (valid.length === 0) return { own, lowestOther: null, position: 'none' };
  const lowestOther = Math.min(...valid);
  const diff = own - lowestOther;
  return { own, lowestOther, position: Math.abs(diff) < 1 ? 'same' : diff < 0 ? 'lower' : 'higher' };
}

/** This supplier's share (0 to 1) of the units delivered of a product, and whether others delivered it too. */
export function deliveryShare(deliveredBy: Record<string, number>, supplierId: string): { share: number; shared: boolean } {
  const total = Object.values(deliveredBy).reduce((t, n) => t + Math.max(0, n), 0);
  const mine = Math.max(0, deliveredBy[supplierId] ?? 0);
  const others = Object.entries(deliveredBy).some(([id, n]) => id !== supplierId && n > 0);
  return { share: total > 0 ? mine / total : 0, shared: others };
}

export function splitByShare(n: number, share: number): number {
  return Math.round(n * share * 100) / 100;
}

export const INVITE_DAYS = 7;
const DAY = 86_400_000;

type InviteLike = { status: 'invited' | 'active' | 'removed'; invitedAt: string; usedAt?: string };

/** Whether an invite link still works. */
export function inviteState(invite: InviteLike, now: Date): 'valid' | 'expired' | 'used' | 'removed' {
  if (invite.status === 'removed') return 'removed';
  if (invite.status === 'active' || invite.usedAt) return 'used';
  return now.getTime() - new Date(invite.invitedAt).getTime() > INVITE_DAYS * DAY ? 'expired' : 'valid';
}

export function inviteError(a: { name: string; email: string }, existing: { email: string; status: string }[]): string | null {
  if (!a.name.trim()) return 'Enter their name.';
  const email = a.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email.';
  if (existing.some((u) => u.email.toLowerCase() === email && u.status !== 'removed')) return 'This person already has access.';
  return null;
}

/** "Invited, link expires 11 Dec", "Invite expired", "Active" or "Removed". */
export function portalUserLabel(u: InviteLike, now: Date): string {
  if (u.status === 'removed') return 'Removed';
  if (u.status === 'active') return 'Active';
  if (inviteState(u, now) === 'expired') return 'Invite expired';
  const expires = new Date(new Date(u.invitedAt).getTime() + INVITE_DAYS * DAY);
  return `Invited, link expires ${expires.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' })}`;
}
