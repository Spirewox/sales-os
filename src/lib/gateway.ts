/**
 * Paying by card, transfer or USSD — the payment gateway adapter.
 *
 * ──────────────────────────────────────────────────────────────────────
 * THIS IS A MOCK, AND IT HAS TO BE. A card payment cannot be completed by a
 * phone on its own, and the reason is not effort — it is that the phone is
 * the one party in the transaction that must not be trusted.
 *
 *   1. The gateway's PUBLIC key can ship in the app. Its SECRET key cannot,
 *      and the secret key is what initialises a transaction and reads its
 *      true status.
 *   2. VERIFICATION IS SERVER-SIDE OR IT IS NOTHING. The gateway hands the
 *      app a callback saying "success". Anyone can forge that callback. An
 *      order marked paid on the strength of it is an order anyone can have
 *      for free, and the webhook — signed, server-to-server — is the only
 *      statement about money that counts.
 *   3. Card details never touch this code. They are entered in the
 *      gateway's own sheet or page, which is what keeps FudFarmer outside
 *      PCI scope. Any screen in this app that renders a card number field
 *      is a bug, not a feature.
 *
 * So the six functions below are the shape of FudFarmer's OWN endpoints,
 * which wrap the gateway. The screens never see a provider name, a public
 * key, or a `status: "success"` that has not been through a server.
 * ──────────────────────────────────────────────────────────────────────
 *
 * The wallet remains the better path and should keep leading: it settles
 * instantly, costs the business no gateway fee, and is already reconciled.
 * The gateway is for the customer whose wallet is short and who does not
 * want to go and top it up first.
 */

export type Method = 'card' | 'transfer' | 'ussd';

export interface MethodInfo {
  id: Method;
  label: string;
  blurb: string;
  /** Roughly how long until the money is confirmed. */
  settles: string;
}

export const METHODS: MethodInfo[] = [
  { id: 'card', label: 'Card', blurb: 'Debit or credit card', settles: 'Instant' },
  { id: 'transfer', label: 'Bank transfer', blurb: 'To a one-time account number', settles: 'Instant' },
  { id: 'ussd', label: 'USSD', blurb: 'Dial a code on your phone', settles: 'Instant' },
];

export type Outcome =
  /** The server says the webhook arrived and the money is real. */
  | { status: 'paid'; reference: string }
  /** Customer backed out of the gateway's sheet. Not an error. */
  | { status: 'cancelled' }
  /** Declined, timed out, or the server could not verify it. */
  | { status: 'failed'; reason: string };

/**
 * MOCK. Stands in for: POST to FudFarmer's server, which initialises the
 * transaction with the gateway's secret key, returns a checkout URL, and
 * later confirms the signed webhook.
 *
 * It resolves after a beat because the real one is a network round trip
 * plus a human tapping through a gateway sheet, and a UI built against an
 * instant promise is a UI with no pending state.
 *
 * `method` is unused by the mock and required by the real endpoint, which
 * initialises card, transfer and USSD differently. Keeping it in the
 * signature means every call site is already correct when it lands.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- see above
export function pay(amount: number, method: Method): Promise<Outcome> {
  const reference = `ff-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return new Promise((resolve) => {
    setTimeout(() => {
      if (amount <= 0) {
        resolve({ status: 'failed', reason: 'Nothing to pay.' });
        return;
      }
      // The mock always succeeds. The real one does not, which is why the
      // screens handle `cancelled` and `failed` even though nothing here
      // produces them yet — a happy-path-only mock grows a happy-path-only
      // UI, and the first real decline then has nowhere to go.
      resolve({ status: 'paid', reference });
    }, 1400);
  });
}
