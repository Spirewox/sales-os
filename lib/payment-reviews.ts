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
  /**
   * A transfer or card over what was owed (crm-pos-be specs/pos-overpayment.md): only amountDueKobo counts,
   * the rest is overpaid. sentKobo is what the reviewer should see arrive. Both 0/amountDueKobo when not overpaid.
   */
  overpaidKobo: number;
  sentKobo: number;
  /** Split payments: the whole sale, and its other parts that count (paid or waiting). Empty for a one-part sale. */
  saleTotalKobo: number;
  otherParts: { method: string | null; amountKobo: number; status: PaymentPartStatus | null }[];
  method: string | null;
  reference: string | null;
  hasPhoto: boolean;
  /** Offline mode phase 4: the till took this payment with the network down, at recordedAt. */
  offline: boolean;
  recordedAt: string | null;
  /** The till has a receipt photo for it that hasn't reached SalesOS yet. */
  photoPending: boolean;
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
  /** What the customer sent beyond amountKobo (not counted towards the sale). */
  overpaidKobo: number;
  reference: string | null;
  note: string | null;
  hasPhoto: boolean;
  /** Offline mode phase 4: taken with the network down, at recordedAt; photoPending while its photo is still on the till. */
  offline: boolean;
  recordedAt: string | null;
  photoPending: boolean;
  submittedByName: string | null;
  submittedByMe: boolean;
  submittedAt: string | null;
  decision: 'approved' | 'rejected' | 'cancelled' | null;
  decisionReason: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  /** Split payments: the part this submission is for, and whether this person can decide it. */
  partId: string | null;
  canDecide: boolean;
};

/** One part of a split till payment: cash counted, a Moniepoint request, or a transfer/card sent for review. */
export type PaymentPartStatus = 'confirmed' | 'pending' | 'under_review' | 'rejected' | 'cancelled';
export type PaymentPart = {
  id: string;
  method: string | null;
  channel: 'manual' | 'moniepoint' | 'review' | null;
  amountKobo: number;
  overpaidKobo: number;
  status: PaymentPartStatus | null;
  reference: string | null;
  submissionId: string | null;
  confirmedByName: string | null;
  confirmedAt: string | null;
};

export const PAYMENT_PART_STATUS_LABEL: Record<PaymentPartStatus, string> = {
  confirmed: 'Paid',
  pending: 'Waiting on terminal',
  under_review: 'Under review',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export const paymentPartTone = (s: PaymentPartStatus | null) =>
  s === 'confirmed' ? 'good' : s === 'pending' || s === 'under_review' ? 'warning' : 'neutral';

export const PAYMENT_PART_CHANNEL_LABEL: Record<NonNullable<PaymentPart['channel']>, string> = {
  manual: 'Cash at the till',
  moniepoint: 'Moniepoint',
  review: 'Sent for review',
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
  /** Split payments: every submission still waiting for a decision, and every part of the payment. */
  openSubmissionIds: string[];
  parts: PaymentPart[];
  /** What the till collects now: the sale total, less any part on credit. */
  dueKobo: number;
  paidKobo: number;
  heldKobo: number;
  remainingKobo: number;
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
  offline?: boolean; recorded_at?: Nullable<string>; photo_pending?: boolean;
  sale_total_kobo?: number;
  other_parts?: { method: Nullable<string>; amount_kobo: number; status: Nullable<PaymentPartStatus> }[];
  overpaid_kobo?: number;
  sent_kobo?: number;
};

export type ApiPaymentReview = ApiPaymentReviewRow & {
  total_kobo: number;
  open_submission_id: Nullable<string>;
  open_submission_ids?: string[];
  parts?: {
    id: string; method: Nullable<string>; channel: Nullable<'manual' | 'moniepoint' | 'review'>; amount_kobo: number; overpaid_kobo?: number; status: Nullable<PaymentPartStatus>;
    reference: Nullable<string>; submission_id: Nullable<string>; confirmed_by_name: Nullable<string>; confirmed_at: Nullable<string>;
  }[];
  due_kobo?: number;
  paid_kobo?: number;
  held_kobo?: number;
  remaining_kobo?: number;
  pending_decision: Nullable<{ action: PaymentReviewAction }>;
  submissions: {
    id: string; method: Nullable<string>; amount_kobo: number; overpaid_kobo?: number; reference: Nullable<string>; note: Nullable<string>; has_photo: boolean;
    submitted_by_name: Nullable<string>; submitted_by_me?: boolean; submitted_at: Nullable<string>;
    decision: Nullable<'approved' | 'rejected' | 'cancelled'>; decision_reason: Nullable<string>; decided_by_name: Nullable<string>; decided_at: Nullable<string>;
    part_id?: Nullable<string>; can_decide?: boolean;
    offline?: boolean; recorded_at?: Nullable<string>; photo_pending?: boolean;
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
    overpaidKobo: r.overpaid_kobo ?? 0,
    sentKobo: r.sent_kobo ?? (r.amount_due_kobo ?? 0) + (r.overpaid_kobo ?? 0),
    saleTotalKobo: r.sale_total_kobo ?? r.amount_due_kobo ?? 0,
    otherParts: (r.other_parts ?? []).map((p) => ({ method: p.method ?? null, amountKobo: p.amount_kobo ?? 0, status: p.status ?? null })),
    method: r.method ?? null,
    reference: r.reference ?? null,
    hasPhoto: !!r.has_photo,
    offline: !!r.offline,
    recordedAt: r.recorded_at ?? null,
    photoPending: !!r.photo_pending,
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
    openSubmissionIds: r.open_submission_ids ?? (r.open_submission_id ? [r.open_submission_id] : []),
    dueKobo: r.due_kobo ?? r.total_kobo ?? 0,
    ...paymentParts(r),
    pendingAction: r.pending_decision?.action ?? null,
    submissions: (r.submissions ?? []).map((s) => ({
      id: s.id,
      method: s.method ?? null,
      amountKobo: s.amount_kobo ?? 0,
      overpaidKobo: s.overpaid_kobo ?? 0,
      reference: s.reference ?? null,
      note: s.note ?? null,
      hasPhoto: !!s.has_photo,
      offline: !!s.offline,
      recordedAt: s.recorded_at ?? null,
      photoPending: !!s.photo_pending,
      submittedByName: s.submitted_by_name ?? null,
      submittedByMe: !!s.submitted_by_me,
      submittedAt: s.submitted_at ?? null,
      decision: s.decision ?? null,
      decisionReason: s.decision_reason ?? null,
      decidedByName: s.decided_by_name ?? null,
      decidedAt: s.decided_at ?? null,
      partId: s.part_id ?? null,
      // An older API sends no per-submission flag: only the open submission could be decided.
      canDecide: s.can_decide ?? (!!r.can_decide && s.id === r.open_submission_id),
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

/** "₦33.35 overpaid" for a transfer or card over what was owed, or null when it wasn't. */
export const overpaidLabel = (kobo: number | null | undefined) => (kobo && kobo > 0 ? `${formatKoboExact(kobo)} overpaid` : null);

/** The photo endpoint for one submission (served by the CRM backend; never a bucket URL). */
export const paymentReviewPhotoPath = (reviewId: string, submissionId: string) =>
  `payment-reviews/${encodeURIComponent(reviewId)}/submissions/${encodeURIComponent(submissionId)}/photo`;

/**
 * The parts of the payment. An API from before split payments sends none: then each submission is a part
 * of the whole amount due, and an approved one paid it.
 */
function paymentParts(r: ApiPaymentReview): Pick<PaymentReview, 'parts' | 'paidKobo' | 'heldKobo' | 'remainingKobo'> {
  if (r.parts) {
    return {
      parts: r.parts.map((p) => ({
        id: p.id, method: p.method ?? null, channel: p.channel ?? null, amountKobo: p.amount_kobo ?? 0, overpaidKobo: p.overpaid_kobo ?? 0, status: p.status ?? null, reference: p.reference ?? null,
        submissionId: p.submission_id ?? null, confirmedByName: p.confirmed_by_name ?? null, confirmedAt: p.confirmed_at ?? null,
      })),
      paidKobo: r.paid_kobo ?? 0,
      heldKobo: r.held_kobo ?? 0,
      remainingKobo: r.remaining_kobo ?? 0,
    };
  }
  const parts: PaymentPart[] = (r.submissions ?? []).map((s) => ({
    id: s.id, method: s.method ?? null, channel: 'review', amountKobo: s.amount_kobo ?? 0, overpaidKobo: s.overpaid_kobo ?? 0,
    status: s.decision === 'approved' ? 'confirmed' : s.decision ?? 'under_review', reference: s.reference ?? null, submissionId: s.id,
    confirmedByName: s.decision === 'approved' ? s.decided_by_name ?? null : null, confirmedAt: s.decision === 'approved' ? s.decided_at ?? null : null,
  }));
  const sum = (st: PaymentPartStatus) => parts.filter((p) => p.status === st).reduce((a, p) => a + p.amountKobo, 0);
  const paid = sum('confirmed');
  const held = sum('under_review') + sum('pending');
  return { parts, paidKobo: paid, heldKobo: held, remainingKobo: Math.max(0, (r.amount_due_kobo ?? 0) - paid - held) };
}

/**
 * A list row's other parts, so a split sale reads as one sale: "Split sale: Cash ₦1,700 paid".
 * Null for a sale paid in one part.
 */
export function splitSummary(row: Pick<PaymentReviewRow, 'otherParts'>): string | null {
  if (!row.otherParts.length) return null;
  const parts = row.otherParts.map((p) => {
    const state = p.status ? PAYMENT_PART_STATUS_LABEL[p.status].toLowerCase() : null;
    return [p.method ?? 'Payment', formatKoboExact(p.amountKobo), state].filter(Boolean).join(' ');
  });
  return `Split sale: ${parts.join(', ')}`;
}

/** Parts other than the one a submission is for, that count towards the sale (paid or waiting). */
export const otherLiveParts = (review: Pick<PaymentReview, 'parts'>, submissionId: string | null) =>
  review.parts.filter((p) => p.submissionId !== submissionId && (p.status === 'confirmed' || p.status === 'pending' || p.status === 'under_review'));
