/**
 * Flagged credit and sale reviews: types, labels and the API mapping (backend: src/credit-reviews).
 * A sale with a credit is reviewed as its credit; a sale with no credit gets a sale review.
 */

export type ReviewReason = 'wrong_customer' | 'not_a_sale' | 'wrong_amount' | 'disputed' | 'other';
export type ReviewActionKind = 'move_to_customer' | 'void_sale' | 'correct_amount' | 'write_off' | 'extend_due_date' | 'other';
export type ReviewStatus = 'open' | 'applying' | 'approved' | 'rejected' | 'cancelled';
export type ReviewKind = 'credit' | 'sale';

export const REVIEW_REASONS: { value: ReviewReason; label: string }[] = [
  { value: 'wrong_customer', label: 'Wrong customer' },
  { value: 'not_a_sale', label: 'Sale should not exist' },
  { value: 'wrong_amount', label: 'Wrong amount' },
  { value: 'disputed', label: 'Customer disputes it' },
  { value: 'other', label: 'Other' },
];

export const REVIEW_ACTIONS: { value: ReviewActionKind; label: string; hint: string }[] = [
  { value: 'move_to_customer', label: 'Move the sale to another customer', hint: 'The sale, its credit and any payments move to the right customer.' },
  { value: 'void_sale', label: 'Void the sale', hint: 'For a sale that should not exist. Stock goes back and any credit is voided. A till sale needs its refund recorded on the till first.' },
  { value: 'correct_amount', label: 'Correct the amount', hint: 'Sets the sale to the right amount; the credit follows.' },
  { value: 'write_off', label: 'Write off the balance', hint: 'Clears what is still owed without a payment.' },
  { value: 'extend_due_date', label: 'Extend the due date', hint: 'Gives the customer more time.' },
  { value: 'other', label: 'Other', hint: 'Handled outside SalesOS; describe it in the note.' },
];

/** What can be done about a sale with no credit: nothing is owed, so no write-off or due date. */
export const SALE_REVIEW_ACTION_KINDS: ReviewActionKind[] = ['move_to_customer', 'void_sale', 'correct_amount', 'other'];

/** The actions that apply to a review of this kind. */
export const actionKindsFor = (kind: ReviewKind): ReviewActionKind[] =>
  kind === 'sale' ? SALE_REVIEW_ACTION_KINDS : REVIEW_ACTIONS.map((a) => a.value);

/** The reason the advised action usually follows from, so the form can suggest it. */
export const SUGGESTED_ACTION: Record<ReviewReason, ReviewActionKind> = {
  wrong_customer: 'move_to_customer',
  not_a_sale: 'void_sale',
  wrong_amount: 'correct_amount',
  disputed: 'other',
  other: 'other',
};

export type ReviewAction = {
  kind: ReviewActionKind;
  label: string;
  customerId?: string;
  customerName?: string;
  amount?: number;
  dueDate?: string;
};

export type CreditReview = {
  id: string;
  kind: ReviewKind;
  /** None for a sale review. */
  creditId: string | null;
  saleId: string;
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
  raisedAt: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
  applied?: ReviewAction;
  outcome?: string;
  canDecide: boolean;
  raisedByMe: boolean;
};

/** What a person sends when flagging, or a reviewer when applying another action. */
export type ReviewActionInput = { kind: ReviewActionKind; customer_id?: string; amount?: number; due_date?: string };

type ApiAction = { kind: ReviewActionKind; label?: string; customer_id?: string; customer_name?: string; amount?: number; due_date?: string };
export type ApiCreditReview = {
  id: string; kind?: ReviewKind; credit_id: string | null; sale_id: string; customer_id: string; customer_name: string; amount_owed: number; sale_amount?: number;
  reason: ReviewReason; reason_label?: string; note: string; advised: ApiAction; status: ReviewStatus;
  raised_by_name: string; raised_at: string; decided_by_name?: string; decided_at?: string; decision_note?: string;
  applied?: ApiAction; outcome?: string; can_decide?: boolean; raised_by_me?: boolean;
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
  };
}

export function mapCreditReview(r: ApiCreditReview): CreditReview {
  return {
    id: r.id,
    kind: r.kind ?? 'credit',
    creditId: r.credit_id ?? null,
    saleId: r.sale_id,
    customerId: r.customer_id,
    customerName: r.customer_name,
    amountOwed: r.amount_owed ?? 0,
    saleAmount: r.sale_amount,
    reason: r.reason,
    reasonLabel: r.reason_label ?? REVIEW_REASONS.find((x) => x.value === r.reason)?.label ?? r.reason,
    note: r.note,
    advised: mapAction(r.advised)!,
    status: r.status,
    raisedByName: r.raised_by_name,
    raisedAt: r.raised_at,
    decidedByName: r.decided_by_name,
    decidedAt: r.decided_at,
    decisionNote: r.decision_note,
    applied: mapAction(r.applied),
    outcome: r.outcome,
    canDecide: !!r.can_decide,
    raisedByMe: !!r.raised_by_me,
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
  return null;
}

export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  open: 'Waiting for review',
  applying: 'Being applied',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Withdrawn',
};
