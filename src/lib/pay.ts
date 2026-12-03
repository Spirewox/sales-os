/**
 * One way to take money, for everything the app sells.
 *
 * There were four. The basket offered the wallet or a card; a Wi-Fi pass
 * offered the wallet and nothing else; a share and an event seat offered the
 * wallet or a conversation on WhatsApp. Same customer, same money, four
 * different answers to "how do I pay for this" — and the one that mattered,
 * paying by card when the wallet is short, existed on exactly one screen.
 *
 * So the options live here and every screen asks this file. Adding a method
 * — Opay, a transfer to a static account, pay-on-collection — is one change
 * in one place rather than four that will drift.
 *
 * ──────────────────────────────────────────────────────────────────────
 * WHAT THIS DOES NOT UNIFY: what paying MEANS. Buying a Wi-Fi pass starts a
 * clock immediately; paying for an animal share holds money against a slot a
 * person still has to confirm; a basket becomes an order to collect. The
 * mechanism is shared, the consequence is not, and each caller supplies its
 * own words for what just happened — see `note` on the component.
 * ──────────────────────────────────────────────────────────────────────
 */

import { METHODS, type Method, pay as gatewayPay } from './gateway';
import { spend } from './wallet';

/** The wallet, or any of the gateway's methods. */
export type PayMethod = 'wallet' | Method;

export interface PayOption {
  id: PayMethod;
  label: string;
  /** Filled in by the caller for the wallet, which has a balance to show. */
  sub?: string;
}

/** The wallet first, always. It settles instantly, costs the business no
 *  gateway fee and is already reconciled against the books. */
export function options(balance: number, naira: (n: number) => string): PayOption[] {
  return [
    { id: 'wallet', label: 'Wallet', sub: `${naira(balance)} available` },
    ...METHODS.map((m) => ({ id: m.id as PayMethod, label: m.label, sub: m.blurb })),
  ];
}

export function labelOf(method: PayMethod): string {
  return method === 'wallet' ? 'Wallet' : (METHODS.find((m) => m.id === method)?.label ?? 'Card');
}

/** Only the wallet can be short. A card either goes through or does not, and
 *  this app has no way of knowing which until the gateway answers. */
export function affordable(method: PayMethod, amount: number, balance: number): boolean {
  return method !== 'wallet' || balance >= amount;
}

export type Settled =
  | { ok: true; reference: string }
  | { ok: false; reason: string }
  /** Backed out of the gateway sheet. Not a failure, and not worth a toast. */
  | { ok: false; cancelled: true; reason: string };

/**
 * Take the money.
 *
 * The wallet is synchronous and the gateway is not, so this is async for
 * both — a caller written against a synchronous wallet is a caller that has
 * to be rewritten the day someone picks a card.
 *
 * `reference` is the wallet entry id or the gateway's reference. Callers
 * record it against whatever they just sold, so the payment and the thing
 * paid for stay one event seen from two sides.
 */
export async function settle(
  amount: number,
  description: string,
  method: PayMethod
): Promise<Settled> {
  if (method === 'wallet') {
    // spend() re-checks the balance and returns null rather than writing a
    // negative one: two taps on a slow screen is all it takes to try to
    // spend the same money twice.
    const entry = spend(amount, description);
    return entry
      ? { ok: true, reference: entry.id }
      : { ok: false, reason: 'Your balance has changed. Check it and try again.' };
  }

  const out = await gatewayPay(amount, method);
  if (out.status === 'paid') return { ok: true, reference: out.reference };
  if (out.status === 'cancelled') return { ok: false, cancelled: true, reason: 'Payment cancelled' };
  return { ok: false, reason: out.reason };
}
