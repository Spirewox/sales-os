/**
 * Where a till checkout's payment stands, in the same words and colours as the till (crm-pos-mobile
 * src/lib/checkout-status.ts), so a manager reading the CRM and a cashier at the Z92 see the same status.
 * Tones are StatusBadge's: good = green, warning = amber, info = blue, danger = red, neutral = grey.
 */
import type { Tone } from '@/components/app';
import type { PaymentReviewState } from './payment-reviews';

export type CheckoutStatusInput = {
  status: string;
  reviewState?: string | null;
  rejected?: boolean;
  paidKobo?: number;
  dueKobo?: number;
  expired?: boolean;
};

export type CheckoutStatus = { label: string; tone: Tone; detail?: string };

const COLLECTING = ['awaiting', 'review', 'payment_review', 'pending'];

export function checkoutStatus(input: CheckoutStatusInput, format: (kobo: number) => string = String): CheckoutStatus {
  const { status } = input;
  if (status === 'completed') return { label: 'Completed', tone: 'good' };
  if (status === 'voided') return { label: 'Voided', tone: 'neutral' };
  if (status === 'refunded') return { label: 'Refunded', tone: 'neutral' };
  if (status === 'cancelled') return { label: 'Cancelled', tone: 'neutral' };
  if (input.expired) return { label: 'Expired', tone: 'neutral' };
  if (!COLLECTING.includes(status)) return { label: status ? status[0].toUpperCase() + status.slice(1) : 'Unknown', tone: 'neutral' };
  if (input.rejected) return { label: 'Review rejected', tone: 'danger' };
  if (status === 'payment_review' || status === 'review' || ['waiting', 'deciding'].includes(input.reviewState ?? '')) {
    return { label: 'Payment under review', tone: 'info' };
  }
  const paid = input.paidKobo ?? 0;
  const due = input.dueKobo ?? 0;
  if (paid > 0 && paid < due) return { label: 'Part paid', tone: 'warning', detail: `${format(paid)} of ${format(due)} paid` };
  return { label: 'Waiting for payment', tone: 'warning' };
}

/** The checkout status for a payment review's state (the payment review list and drawer). */
export function reviewCheckoutStatus(state: PaymentReviewState): CheckoutStatus {
  if (state === 'approved') return checkoutStatus({ status: 'completed' });
  if (state === 'cancelled') return checkoutStatus({ status: 'cancelled' });
  if (state === 'rejected') return checkoutStatus({ status: 'payment_review', rejected: true });
  return checkoutStatus({ status: 'payment_review', reviewState: state });
}
