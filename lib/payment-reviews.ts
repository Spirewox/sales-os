/**
 * Till payments sent for review: types, labels and the API mapping (backend: src/payment-reviews,
 * contract: crm-pos-be docs/payment-review.md). The till sends a transfer, card or other payment it
 * could not confirm itself; a reviewer approves, rejects or cancels it. Amounts are in kobo.
 */

export type PaymentReviewState = 'waiting' | 'deciding' | 'rejected' | 'approved' | 'cancelled';
export type PaymentReviewAction = 'approve' | 'reject' | 'cancel';
export type PaymentReviewFilter = 'open' | 'waiting' | 'rejected' | 'approved' | 'cancelled' | 'all';

export const PAYMENT_REVIEW_FILTERS: { value: PaymentReviewFilter; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'waiting', label: 'Waiting for review' },
  { value: 'rejected', label: 'Sent back to the till' },
  { value: 'approved', label: 'Approved' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'all', label: 'All' },
];

export const PAYMENT_REVIEW_STATE_LABEL: Record<PaymentReviewState, string> = {
  waiting: 'Waiting for review',
  deciding: 'Applying…',
  rejected: 'Sent back to the till',
  approved: 'Approved',
  cancelled: 'Sale cancelled',
};

/** Waiting needs a reviewer; rejected waits on the till; deciding is being applied. */
export const paymentReviewTone = (s: PaymentReviewState) =>
  s === 'waiting' ? 'warning' : s === 'approved' ? 'good' : s === 'cancelled' ? 'danger' : 'neutral';

export const SUBMISSION_DECISION_LABEL: Record<'approved' | 'rejected' | 'cancelled', string> = {
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Sale cancelled',
};

export type PaymentReviewRow = {
  id: string;
  saleRef: string;
  createdAt: string | null;
  hubId: string | null;
  hubName: string | null;
  cashierName: string | null;
  customerName: string | null;
  amountDueKobo: number;
  method: string | null;
  reference: string | null;
  hasPhoto: boolean;
  state: PaymentReviewState;
  submissionCount: number;
  openedAt: string | null;
  updatedAt: string | null;
  error: string | null;
};

export type PaymentSubmission = {
  id: string;
  method: string | null;
  amountKobo: number;
  reference: string | null;
  note: string | null;
  hasPhoto: boolean;
  submittedByName: string | null;
  submittedByMe: boolean;
  submittedAt: string | null;
  decision: 'approved' | 'rejected' | 'cancelled' | null;
  decisionReason: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
};

export type PaymentReviewLine = { name: string; unit: string | null; qty: number; unitPriceKobo: number; discountKobo: number; lineTotalKobo: number };

export type PaymentAttempt = {
  id: string;
  provider: string | null;
  method: string | null;
  status: string | null;
  amountKobo: number;
  merchantReference: string | null;
  providerReference: string | null;
  terminalSerial: string | null;
  createdAt: string | null;
  paidAt: string | null;
};

export type PaymentReview = PaymentReviewRow & {
  totalKobo: number;
  openSubmissionId: string | null;
  pendingAction: PaymentReviewAction | null;
  submissions: PaymentSubmission[];
  lines: PaymentReviewLine[];
  attempts: PaymentAttempt[];
  canDecide: boolean;
  cannotDecideReason: 'not_waiting' | 'own_submission' | 'no_permission' | null;
};

type Nullable<T> = T | null | undefined;

export type ApiPaymentReviewRow = {
  id: string; sale_ref: string; created_at: Nullable<string>; hub_id: Nullable<string>; hub_name: Nullable<string>;
  cashier_name: Nullable<string>; customer_name: Nullable<string>; amount_due_kobo: number; method: Nullable<string>;
  reference: Nullable<string>; has_photo: boolean; state: PaymentReviewState; submission_count: number;
  opened_at: Nullable<string>; updated_at: Nullable<string>; error: Nullable<string>;
};

export type ApiPaymentReview = ApiPaymentReviewRow & {
  total_kobo: number;
  open_submission_id: Nullable<string>;
  pending_decision: Nullable<{ action: PaymentReviewAction }>;
  submissions: {
    id: string; method: Nullable<string>; amount_kobo: number; reference: Nullable<string>; note: Nullable<string>; has_photo: boolean;
    submitted_by_name: Nullable<string>; submitted_by_me?: boolean; submitted_at: Nullable<string>;
    decision: Nullable<'approved' | 'rejected' | 'cancelled'>; decision_reason: Nullable<string>; decided_by_name: Nullable<string>; decided_at: Nullable<string>;
  }[];
  lines: { name: string; unit: Nullable<string>; qty: number; unit_price_kobo: number; discount_kobo: number; line_total_kobo: number }[];
  attempts: {
    id: string; provider: Nullable<string>; method: Nullable<string>; status: Nullable<string>; amount_kobo: number;
    merchant_reference: Nullable<string>; provider_reference: Nullable<string>; terminal_serial: Nullable<string>; created_at: Nullable<string>; paid_at: Nullable<string>;
  }[];
  can_decide: boolean;
  cannot_decide_reason: Nullable<'not_waiting' | 'own_submission' | 'no_permission'>;
};

export function mapPaymentReviewRow(r: ApiPaymentReviewRow): PaymentReviewRow {
  return {
    id: r.id,
    saleRef: r.sale_ref,
    createdAt: r.created_at ?? null,
    hubId: r.hub_id ?? null,
    hubName: r.hub_name ?? null,
    cashierName: r.cashier_name ?? null,
    customerName: r.customer_name ?? null,
    amountDueKobo: r.amount_due_kobo ?? 0,
    method: r.method ?? null,
    reference: r.reference ?? null,
    hasPhoto: !!r.has_photo,
    state: r.state,
    submissionCount: r.submission_count ?? 0,
    openedAt: r.opened_at ?? null,
    updatedAt: r.updated_at ?? null,
    error: r.error ?? null,
  };
}

export function mapPaymentReview(r: ApiPaymentReview): PaymentReview {
  return {
    ...mapPaymentReviewRow(r),
    totalKobo: r.total_kobo ?? 0,
    openSubmissionId: r.open_submission_id ?? null,
    pendingAction: r.pending_decision?.action ?? null,
    submissions: (r.submissions ?? []).map((s) => ({
      id: s.id,
      method: s.method ?? null,
      amountKobo: s.amount_kobo ?? 0,
      reference: s.reference ?? null,
      note: s.note ?? null,
      hasPhoto: !!s.has_photo,
      submittedByName: s.submitted_by_name ?? null,
      submittedByMe: !!s.submitted_by_me,
      submittedAt: s.submitted_at ?? null,
      decision: s.decision ?? null,
      decisionReason: s.decision_reason ?? null,
      decidedByName: s.decided_by_name ?? null,
      decidedAt: s.decided_at ?? null,
    })),
    lines: (r.lines ?? []).map((l) => ({
      name: l.name, unit: l.unit ?? null, qty: l.qty ?? 0, unitPriceKobo: l.unit_price_kobo ?? 0, discountKobo: l.discount_kobo ?? 0, lineTotalKobo: l.line_total_kobo ?? 0,
    })),
    attempts: (r.attempts ?? []).map((a) => ({
      id: a.id, provider: a.provider ?? null, method: a.method ?? null, status: a.status ?? null, amountKobo: a.amount_kobo ?? 0,
      merchantReference: a.merchant_reference ?? null, providerReference: a.provider_reference ?? null, terminalSerial: a.terminal_serial ?? null,
      createdAt: a.created_at ?? null, paidAt: a.paid_at ?? null,
    })),
    canDecide: !!r.can_decide,
    cannotDecideReason: r.cannot_decide_reason ?? null,
  };
}

/** Exact naira from kobo, with kobo shown when there are any: ₦21,950 or ₦21,950.50. */
export function formatKoboExact(kobo: number | null | undefined): string {
  if (kobo == null || Number.isNaN(kobo)) return '-';
  const sign = kobo < 0 ? '-' : '';
  const abs = Math.abs(Math.round(kobo));
  const digits = abs % 100 === 0 ? 0 : 2;
  return `${sign}₦${(abs / 100).toLocaleString('en-NG', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** The photo endpoint for one submission (served by the CRM backend; never a bucket URL). */
export const paymentReviewPhotoPath = (reviewId: string, submissionId: string) =>
  `payment-reviews/${encodeURIComponent(reviewId)}/submissions/${encodeURIComponent(submissionId)}/photo`;
