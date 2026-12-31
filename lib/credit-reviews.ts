/**
 * Flagged credit and sale reviews: types, labels and the API mapping (backend: src/credit-reviews).
 * A sale with a credit is reviewed as its credit; a sale with no credit gets a sale review.
 */

import { lagosDay } from './period';

/** Why a person flags a credit or sale. */
export type RaiseReason = 'wrong_customer' | 'not_a_sale' | 'wrong_amount' | 'wrong_date' | 'disputed' | 'not_collecting' | 'other';
/** Why the POS API flagged a sale a till made offline. Only the system raises these. */
export type OfflineReason = 'offline_stock_shortfall' | 'offline_price_difference' | 'offline_cashier' | 'offline_approval' | 'offline_customer';
export type ReviewReason = RaiseReason | OfflineReason;
export type ReviewActionKind = 'move_to_customer' | 'void_sale' | 'correct_amount' | 'change_date' | 'write_off' | 'archive' | 'extend_due_date' | 'other';
export type ReviewStatus = 'open' | 'applying' | 'approved' | 'rejected' | 'cancelled';
export type ReviewKind = 'credit' | 'sale';

export const REVIEW_REASONS: { value: RaiseReason; label: string }[] = [
  { value: 'wrong_customer', label: 'Wrong customer' },
  { value: 'not_a_sale', label: 'Sale should not exist' },
  { value: 'wrong_amount', label: 'Wrong amount' },
  { value: 'wrong_date', label: 'Wrong date' },
  { value: 'disputed', label: 'Customer disputes it' },
  { value: 'not_collecting', label: 'Not collecting it for now' },
  { value: 'other', label: 'Other' },
];

export const REVIEW_ACTIONS: { value: ReviewActionKind; label: string; hint: string }[] = [
  { value: 'move_to_customer', label: 'Move the sale to another customer', hint: 'The sale, its credit and any payments move to the right customer.' },
  { value: 'void_sale', label: 'Void the sale', hint: 'For a sale that should not exist. Stock goes back and any credit is voided. A paid till sale can only be voided as a duplicate of another sale.' },
  { value: 'correct_amount', label: 'Correct the amount', hint: 'Sets the sale to the right amount; the credit follows.' },
  { value: 'change_date', label: 'Change the sale date', hint: 'Moves the sale to the day it really happened, up to 2 weeks back. Payments and stock keep their own dates.' },
  { value: 'write_off', label: 'Write off the balance', hint: 'Clears what is still owed without a payment.' },
  { value: 'archive', label: 'Archive the credit', hint: 'The customer still owes it, but it leaves the outstanding and overdue figures until someone restores it. This is not a write-off.' },
  { value: 'extend_due_date', label: 'Extend the due date', hint: 'Gives the customer more time.' },
  { value: 'other', label: 'Other', hint: 'Nothing changes in SalesOS. Someone has to handle it themselves.' },
];

/** What can be done about a sale with no credit: nothing is owed, so no write-off or due date. */
export const SALE_REVIEW_ACTION_KINDS: ReviewActionKind[] = ['move_to_customer', 'void_sale', 'correct_amount', 'change_date', 'other'];

/** The actions that apply to a review of this kind. */
export const actionKindsFor = (kind: ReviewKind): ReviewActionKind[] =>
  kind === 'sale' ? SALE_REVIEW_ACTION_KINDS : REVIEW_ACTIONS.map((a) => a.value);

/** The reason the advised action usually follows from, so the form can suggest it. */
export const SUGGESTED_ACTION: Record<RaiseReason, ReviewActionKind> = {
  wrong_customer: 'move_to_customer',
  not_a_sale: 'void_sale',
  wrong_amount: 'correct_amount',
  wrong_date: 'change_date',
  disputed: 'other',
  not_collecting: 'archive',
  other: 'other',
};

export const OFFLINE_REASON_LABEL: Record<OfflineReason, string> = {
  offline_stock_shortfall: 'Offline sale: more than the stock',
  offline_price_difference: 'Offline sale: price differs',
  offline_cashier: 'Offline sale: cashier not allowed',
  offline_approval: 'Offline sale: discount approval failed',
  offline_customer: 'Offline sale: customer not added',
};

/** A label for any reason, the person's or the system's. */
export const reasonLabel = (reason: ReviewReason): string =>
  REVIEW_REASONS.find((x) => x.value === reason)?.label ?? OFFLINE_REASON_LABEL[reason as OfflineReason] ?? reason;

/** One check the POS API ran on an offline sale that failed: what the till had against what the server has. */
export type OfflineCheck = { reason: OfflineReason; label: string; summary: string; items: { label: string; till: string; server: string }[] };

export type ReviewAction = {
  kind: ReviewActionKind;
  label: string;
  customerId?: string;
  customerName?: string;
  amount?: number;
  dueDate?: string;
  /** change_date: the day the sale should be on, and the day it was on (YYYY-MM-DD). */
  saleDate?: string;
  fromDate?: string;
  /** void_sale: the sale it was entered twice as, and that sale's day. */
  duplicateOf?: string;
  duplicateDate?: string;
};

export type ReviewedSale = {
  date: string;
  /** The day it was first recorded on, when its date was changed since. */
  movedFrom?: string;
  items: string;
  location?: string;
  recordedBy?: string;
  paid: number;
  paymentType?: string;
  tillRef?: string;
};

/** The sale number the Sales page shows. */
export const reviewSaleRef = (saleId: string) => `#${saleId.slice(-6).toUpperCase()}`;

export type CreditReview = {
  id: string;
  kind: ReviewKind;
  /** None for a sale review. */
  creditId: string | null;
  saleId: string;
  /** What identifies the sale. */
  sale?: ReviewedSale;
  customerId: string;
  customerName: string;
  amountOwed: number;
  /** Sale reviews: the sale's amount when it was flagged. */
  saleAmount?: number;
  reason: ReviewReason;
  reasonLabel: string;
  note: string;
  advised: ReviewAction;
  status: ReviewStatus;
  raisedByName: string;
  /** Raised by the system (an offline sale's checks), not a person. */
  system: boolean;
  /** Offline sales: every check that failed. */
  offlineChecks: OfflineCheck[];
  raisedAt: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
  applied?: ReviewAction;
  outcome?: string;
  canDecide: boolean;
  raisedByMe: boolean;
  /** Changing the date: the customer already has a sale for the same amount on the new day. */
  sameAmountOnDate: boolean;
};

/** What a person sends when flagging, or a reviewer when applying another action. */
export type ReviewActionInput = { kind: ReviewActionKind; customer_id?: string; amount?: number; due_date?: string; sale_date?: string; duplicate_of?: string };

type ApiAction = { kind: ReviewActionKind; label?: string; customer_id?: string; customer_name?: string; amount?: number; due_date?: string; sale_date?: string; from_date?: string; duplicate_of?: string; duplicate_date?: string };
export type ApiCreditReview = {
  id: string; kind?: ReviewKind; credit_id: string | null; sale_id: string; customer_id: string; customer_name: string; amount_owed: number; sale_amount?: number;
  reason: ReviewReason; reason_label?: string; note: string; advised: ApiAction; status: ReviewStatus;
  raised_by_name: string; raised_at: string; decided_by_name?: string; decided_at?: string; decision_note?: string;
  applied?: ApiAction; outcome?: string; can_decide?: boolean; raised_by_me?: boolean;
  same_amount_on_date?: boolean;
  sale?: { date: string; moved_from?: string; items: string; location?: string; recorded_by?: string; paid?: number; payment_type?: string; till_ref?: string };
  system?: boolean; offline_checks?: { reason: OfflineReason; label?: string; summary: string; items?: { label: string; till: string; server: string }[] }[];
};

const actionLabel = (kind: ReviewActionKind) => REVIEW_ACTIONS.find((a) => a.value === kind)?.label ?? kind;

function mapAction(a: ApiAction | undefined): ReviewAction | undefined {
  if (!a) return undefined;
  return {
    kind: a.kind,
    label: a.label ?? actionLabel(a.kind),
    customerId: a.customer_id,
    customerName: a.customer_name,
    amount: a.amount,
    dueDate: a.due_date ? String(a.due_date).slice(0, 10) : undefined,
    saleDate: a.sale_date,
    fromDate: a.from_date,
    duplicateOf: a.duplicate_of,
    duplicateDate: a.duplicate_date,
  };
}

export function mapCreditReview(r: ApiCreditReview): CreditReview {
  return {
    id: r.id,
    kind: r.kind ?? 'credit',
    creditId: r.credit_id ?? null,
    saleId: r.sale_id,
    sale: r.sale && {
      date: r.sale.date, movedFrom: r.sale.moved_from, items: r.sale.items, location: r.sale.location,
      recordedBy: r.sale.recorded_by, paid: r.sale.paid ?? 0, paymentType: r.sale.payment_type, tillRef: r.sale.till_ref,
    },
    customerId: r.customer_id,
    customerName: r.customer_name,
    amountOwed: r.amount_owed ?? 0,
    saleAmount: r.sale_amount,
    reason: r.reason,
    reasonLabel: r.reason_label ?? reasonLabel(r.reason),
    note: r.note,
    advised: mapAction(r.advised)!,
    status: r.status,
    raisedByName: r.raised_by_name,
    system: !!r.system,
    offlineChecks: (r.offline_checks ?? []).map((c) => ({ reason: c.reason, label: c.label ?? reasonLabel(c.reason), summary: c.summary, items: c.items ?? [] })),
    raisedAt: r.raised_at,
    decidedByName: r.decided_by_name,
    decidedAt: r.decided_at,
    decisionNote: r.decision_note,
    applied: mapAction(r.applied),
    outcome: r.outcome,
    canDecide: !!r.can_decide,
    raisedByMe: !!r.raised_by_me,
    sameAmountOnDate: !!r.same_amount_on_date,
  };
}

/** Why an action can't be sent yet, or null when it is complete. */
export function actionProblem(a: ReviewActionInput, currentCustomerId?: string): string | null {
  if (a.kind === 'move_to_customer') {
    if (!a.customer_id) return 'Choose the right customer';
    if (a.customer_id === currentCustomerId) return 'Choose a different customer';
  }
  if (a.kind === 'correct_amount' && !(Number(a.amount) > 0)) return 'Enter the right amount';
  if (a.kind === 'extend_due_date' && !a.due_date) return 'Choose the new due date';
  if (a.kind === 'change_date' && !a.sale_date) return 'Choose the right sale date';
  return null;
}

/** The sales a paid till sale may have been entered twice as. `required`: it can only be voided by picking one. */
export type SaleDuplicates = { required: boolean; blocked?: string; data: { id: string; date: string; moved_from?: string; amount: number; items: string }[] };

/** Why a void can't be sent yet, or null. `found` is undefined while the matching sales load. */
export function duplicateProblem(a: ReviewActionInput, found: SaleDuplicates | undefined): string | null {
  if (a.kind !== 'void_sale') return null;
  if (!found) return 'Checking the sale';
  if (!found.required) return null;
  if (found.blocked) return 'This sale has to be refunded';
  if (!found.data.length) return 'No matching sale to void it against';
  return found.data.some((s) => s.id === a.duplicate_of) ? null : 'Pick the sale it duplicates';
}

/** The days a sale can be moved to: up to 2 weeks before it was flagged (today, when flagging it now), and never after today. */
export function saleDateRange(flaggedAt?: string, now: Date = new Date()): { min: string; max: string } {
  const flagged = flaggedAt ? new Date(flaggedAt) : now;
  return { min: lagosDay(new Date(flagged.getTime() - 14 * 86_400_000)), max: lagosDay(now) };
}

export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  open: 'Waiting for review',
  applying: 'Being applied',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Withdrawn',
};
