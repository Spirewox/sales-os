import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkoutStatus, reviewCheckoutStatus } from './checkout-status';

const naira = (kobo: number) => `₦${(kobo / 100).toLocaleString('en-NG')}`;

describe('checkout status', () => {
  it('uses the till\'s words and tones', () => {
    assert.deepEqual(checkoutStatus({ status: 'completed' }), { label: 'Completed', tone: 'good' });
    assert.deepEqual(checkoutStatus({ status: 'awaiting' }), { label: 'Waiting for payment', tone: 'warning' });
    assert.deepEqual(checkoutStatus({ status: 'payment_review' }), { label: 'Payment under review', tone: 'info' });
    assert.deepEqual(checkoutStatus({ status: 'awaiting', rejected: true, paidKobo: 1, dueKobo: 2 }), { label: 'Review rejected', tone: 'danger' });
    assert.deepEqual(checkoutStatus({ status: 'cancelled' }), { label: 'Cancelled', tone: 'neutral' });
    assert.deepEqual(checkoutStatus({ status: 'review', expired: true }), { label: 'Expired', tone: 'neutral' });
  });

  it('says how much of a part-paid sale is paid', () => {
    assert.deepEqual(checkoutStatus({ status: 'awaiting', paidKobo: 400_000, dueKobo: 1_000_000 }, naira),
      { label: 'Part paid', tone: 'warning', detail: '₦4,000 of ₦10,000 paid' });
  });

  it('maps payment review states to the same badges', () => {
    assert.equal(reviewCheckoutStatus('waiting').label, 'Payment under review');
    assert.equal(reviewCheckoutStatus('deciding').label, 'Payment under review');
    assert.equal(reviewCheckoutStatus('rejected').label, 'Review rejected');
    assert.equal(reviewCheckoutStatus('approved').label, 'Completed');
    assert.equal(reviewCheckoutStatus('cancelled').label, 'Cancelled');
  });
});
