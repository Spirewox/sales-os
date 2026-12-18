/**
 * Unfinished till checkouts (backend: src/payment-reviews listUnfinished / cancelUnfinished, contract:
 * crm-pos-be docs/payment-review.md "Unfinished checkouts"). A customer paid part of a split sale (cash,
 * say) and left, so nothing finishes it. A reviewer cancels it with a reason: the till releases the
 * stock, no sale is recorded, and the money taken moves to "Money to give back". Amounts are in kobo.
 */

type Nullable<T> = T | null | undefined;

export type UnfinishedPart = { method: string | null; amountKobo: number; status: string | null };

export type UnfinishedRow = {
  id: string;
  saleRef: string | null;
  hubName: string | null;
  cashierName: string | null;
  customerName: string | null;
  totalKobo: number;
  dueKobo: number;
  paidKobo: number;
  remainingKobo: number;
  parts: UnfinishedPart[];
  createdAt: string | null;
  status: string | null;
  reviewState: string | null;
  /** Money was taken and it has been open over 30 minutes. */
  stale: boolean;
  moniepointLive: boolean;
  cancelRequested: boolean;
  cancelError: string | null;
  canCancel: boolean;
};

export type ApiUnfinishedRow = {
  id: string; client_sale_id: Nullable<string>; hub_name: Nullable<string>; cashier_name: Nullable<string>; customer_name: Nullable<string>;
  status?: Nullable<string>; payment_review_state?: Nullable<string>;
  total_kobo: number; due_kobo: number; paid_kobo: number; remaining_kobo: number; created_at: Nullable<string>;
  parts?: { method: Nullable<string>; amount_kobo: number; status: Nullable<string> }[];
  stale?: boolean; moniepoint_live?: boolean; cancel_requested?: boolean; cancel_error?: Nullable<string>; can_cancel?: boolean;
};

export function mapUnfinishedRow(r: ApiUnfinishedRow): UnfinishedRow {
  return {
    id: r.id,
    saleRef: r.client_sale_id ?? null,
    hubName: r.hub_name ?? null,
    cashierName: r.cashier_name ?? null,
    customerName: r.customer_name ?? null,
    totalKobo: r.total_kobo ?? 0,
    dueKobo: r.due_kobo ?? 0,
    paidKobo: r.paid_kobo ?? 0,
    remainingKobo: r.remaining_kobo ?? 0,
    parts: (r.parts ?? []).map((p) => ({ method: p.method ?? null, amountKobo: p.amount_kobo ?? 0, status: p.status ?? null })),
    createdAt: r.created_at ?? null,
    status: r.status ?? null,
    reviewState: r.payment_review_state ?? null,
    stale: !!r.stale,
    moniepointLive: !!r.moniepoint_live,
    cancelRequested: !!r.cancel_requested,
    cancelError: r.cancel_error ?? null,
    canCancel: !!r.can_cancel,
  };
}

/** "Cash ₦4,000": the money taken, which goes to Money to give back if the sale is cancelled. */
export function takenLabel(row: Pick<UnfinishedRow, 'parts'>, format: (kobo: number) => string): string {
  const taken = row.parts.filter((p) => p.status === 'confirmed');
  return taken.length ? taken.map((p) => `${p.method ?? 'Payment'} ${format(p.amountKobo)}`).join(', ') : 'Nothing taken';
}

/** What stops a cancel right now, for the row; null when it can be cancelled. */
export function cancelBlocker(row: Pick<UnfinishedRow, 'cancelRequested' | 'moniepointLive' | 'canCancel'>): string | null {
  if (row.cancelRequested) return 'Being cancelled';
  if (row.moniepointLive) return 'Moniepoint payment in progress: wait up to 5 minutes or check the terminal';
  if (!row.canCancel) return 'Needs a payment reviewer';
  return null;
}

export function cancelReasonError(reason: string): string | null {
  if (!reason.trim()) return 'Say why the sale is cancelled.';
  if (reason.trim().length > 500) return 'Keep the reason under 500 characters.';
  return null;
}
