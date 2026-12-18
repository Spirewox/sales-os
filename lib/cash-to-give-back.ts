/**
 * Money to give back (backend: src/payment-reviews, collection pos_cash_to_give_back, contract:
 * crm-pos-be docs/payment-review.md). When a reviewer cancels a till sale the customer paid in parts,
 * no sale is recorded, but the parts already taken (cash counted, a paid Moniepoint request, an
 * approved transfer) are owed back. Refunds are done in the CRM, so each one waits here until someone
 * records that the money went back. Amounts are in kobo.
 */

export type GiveBackState = 'open' | 'given_back';
export type GiveBackFilter = GiveBackState | 'all';

export const GIVE_BACK_FILTERS: { value: GiveBackFilter; label: string }[] = [
  { value: 'open', label: 'To give back' },
  { value: 'given_back', label: 'Given back' },
  { value: 'all', label: 'All' },
];

export const GIVE_BACK_STATE_LABEL: Record<GiveBackState, string> = { open: 'To give back', given_back: 'Given back' };

export type GiveBackPart = { method: string | null; amountKobo: number; reference: string | null; confirmedByName: string | null };

export type GiveBackRow = {
  id: string;
  saleRef: string | null;
  hubName: string | null;
  customerName: string | null;
  cashierName: string | null;
  totalKobo: number;
  amountKobo: number;
  parts: GiveBackPart[];
  cancelledByName: string | null;
  reason: string | null;
  state: GiveBackState;
  createdAt: string | null;
  givenBackByName: string | null;
  givenBackAt: string | null;
  givenBackNote: string | null;
};

type Nullable<T> = T | null | undefined;

export type ApiGiveBackRow = {
  id: string; sale_ref: Nullable<string>; hub_name: Nullable<string>; customer_name: Nullable<string>; cashier_name: Nullable<string>;
  total_kobo: number; amount_kobo: number;
  parts?: { method: Nullable<string>; amount_kobo: number; reference: Nullable<string>; confirmed_by_name: Nullable<string> }[];
  cancelled_by_name: Nullable<string>; reason: Nullable<string>; status: Nullable<GiveBackState>; created_at: Nullable<string>;
  given_back_by_name: Nullable<string>; given_back_at: Nullable<string>; given_back_note: Nullable<string>;
};

export function mapGiveBackRow(r: ApiGiveBackRow): GiveBackRow {
  return {
    id: r.id,
    saleRef: r.sale_ref ?? null,
    hubName: r.hub_name ?? null,
    customerName: r.customer_name ?? null,
    cashierName: r.cashier_name ?? null,
    totalKobo: r.total_kobo ?? 0,
    amountKobo: r.amount_kobo ?? 0,
    parts: (r.parts ?? []).map((p) => ({ method: p.method ?? null, amountKobo: p.amount_kobo ?? 0, reference: p.reference ?? null, confirmedByName: p.confirmed_by_name ?? null })),
    cancelledByName: r.cancelled_by_name ?? null,
    reason: r.reason ?? null,
    state: r.status === 'given_back' ? 'given_back' : 'open',
    createdAt: r.created_at ?? null,
    givenBackByName: r.given_back_by_name ?? null,
    givenBackAt: r.given_back_at ?? null,
    givenBackNote: r.given_back_note ?? null,
  };
}

/** "Cash ₦2,000, Transfer ₦3,000": how the money was taken, so it goes back the same way. */
export function giveBackPartsLabel(parts: GiveBackPart[], format: (kobo: number) => string): string {
  return parts.length ? parts.map((p) => `${p.method ?? 'Payment'} ${format(p.amountKobo)}`).join(', ') : '-';
}
