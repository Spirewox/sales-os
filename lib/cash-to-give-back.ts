/**
 * Money to give back (backend: src/payment-reviews, collection pos_cash_to_give_back, contract:
 * crm-pos-be docs/payment-review.md). When a reviewer cancels a till sale the customer paid in parts,
 * no sale is recorded, but the parts already taken (cash counted, a paid Moniepoint request, an
 * approved transfer) are owed back. Refunds are done in the CRM, so each one waits here until someone
 * records that the money went back. Amounts are in kobo.
 *
 * Overpayments (crm-pos-be specs/pos-overpayment.md) are listed here too, with origin 'overpaid': cash, a transfer
 * or card a little over what was owed, on a sale that was recorded. Someone gives the extra back, or keeps it
 * for the customer ('kept', a record only: nothing lowers a debt or is spent later).
 */

export type GiveBackState = 'open' | 'given_back' | 'kept';
export type GiveBackOrigin = 'cancelled' | 'overpaid';
export type GiveBackFilter = GiveBackState | 'all';

export const GIVE_BACK_FILTERS: { value: GiveBackFilter; label: string }[] = [
  { value: 'open', label: 'To give back' },
  { value: 'given_back', label: 'Given back' },
  { value: 'kept', label: 'Kept for the customer' },
  { value: 'all', label: 'All' },
];

export const GIVE_BACK_STATE_LABEL: Record<GiveBackState, string> = { open: 'To give back', given_back: 'Given back', kept: 'Kept for the customer' };

/** sentKobo: an overpaid part only, what the customer sent in all (amountKobo is the overpaid extra). */
export type GiveBackPart = { method: string | null; amountKobo: number; sentKobo: number | null; reference: string | null; confirmedByName: string | null };

export type GiveBackRow = {
  id: string;
  origin: GiveBackOrigin;
  /** An open overpayment by a known customer: it may be kept for them instead of given back. */
  canKeep: boolean;
  approvedByName: string | null;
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
  parts?: { method: Nullable<string>; amount_kobo: number; sent_kobo?: Nullable<number>; reference: Nullable<string>; confirmed_by_name: Nullable<string> }[];
  cancelled_by_name: Nullable<string>; reason: Nullable<string>; status: Nullable<GiveBackState>; created_at: Nullable<string>;
  given_back_by_name: Nullable<string>; given_back_at: Nullable<string>; given_back_note: Nullable<string>;
  origin?: Nullable<GiveBackOrigin>; can_keep?: boolean; approved_by_name?: Nullable<string>;
};

export function mapGiveBackRow(r: ApiGiveBackRow): GiveBackRow {
  return {
    id: r.id,
    origin: r.origin === 'overpaid' ? 'overpaid' : 'cancelled',
    canKeep: !!r.can_keep,
    approvedByName: r.approved_by_name ?? null,
    saleRef: r.sale_ref ?? null,
    hubName: r.hub_name ?? null,
    customerName: r.customer_name ?? null,
    cashierName: r.cashier_name ?? null,
    totalKobo: r.total_kobo ?? 0,
    amountKobo: r.amount_kobo ?? 0,
    parts: (r.parts ?? []).map((p) => ({ method: p.method ?? null, amountKobo: p.amount_kobo ?? 0, sentKobo: p.sent_kobo ?? null, reference: p.reference ?? null, confirmedByName: p.confirmed_by_name ?? null })),
    cancelledByName: r.cancelled_by_name ?? null,
    reason: r.reason ?? null,
    state: r.status === 'given_back' || r.status === 'kept' ? r.status : 'open',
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

/**
 * Why the money is owed back. A cancelled sale: "Cancelled: Left, Seun". An overpayment:
 * "Overpaid: Card ₦13,000 for ₦12,966.65 owed, approved by Grace". Cash needs no approval: "recorded by" the cashier.
 */
export function giveBackWhy(row: Pick<GiveBackRow, 'origin' | 'parts' | 'reason' | 'cancelledByName' | 'approvedByName'>, format: (kobo: number) => string): string {
  if (row.origin === 'overpaid') {
    const sent = row.parts.map((p) => (p.sentKobo != null ? `${p.method ?? 'Payment'} ${format(p.sentKobo)} for ${format(p.sentKobo - p.amountKobo)} owed` : `${p.method ?? 'Payment'} ${format(p.amountKobo)} over`));
    const recordedBy = row.parts.find((p) => p.confirmedByName)?.confirmedByName;
    const who = row.approvedByName ? `, approved by ${row.approvedByName}` : recordedBy ? `, recorded by ${recordedBy}` : '';
    return `Overpaid: ${sent.join(', ') || '-'}${who}`;
  }
  return `Cancelled: ${row.reason || '-'}${row.cancelledByName ? `, ${row.cancelledByName}` : ''}`;
}
