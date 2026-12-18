import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mapCreditReview, reasonLabel, REVIEW_REASONS, type ApiCreditReview } from './credit-reviews';

const base: ApiCreditReview = {
  id: 'r1', kind: 'sale', credit_id: null, sale_id: 's1', customer_id: 'c1', customer_name: 'Walk-in customer', amount_owed: 0, sale_amount: 4000,
  reason: 'wrong_amount', note: 'Typed 40,000', advised: { kind: 'correct_amount' }, status: 'open', raised_by_name: 'Grace', raised_at: '2026-12-18T10:00:00.000Z',
};

describe('offline sale reviews (offline mode phase 3)', () => {
  it('maps the system flag and every failed check, till against server', () => {
    const review = mapCreditReview({
      ...base, reason: 'offline_stock_shortfall', reason_label: undefined, note: 'Sold 3 more than the stock.', advised: { kind: 'other' },
      raised_by_name: 'Till (offline sale)', system: true,
      offline_checks: [
        { reason: 'offline_stock_shortfall', summary: 'Sold 3 Units of Rice beyond the saved batches.', items: [{ label: 'Rice', till: '5 Units', server: '2 Units' }] },
        { reason: 'offline_price_difference', label: 'Offline sale: price differs', summary: 'Rice is ₦150.00 on the server.', items: [{ label: 'Rice', till: '₦123.45', server: '₦150.00' }] },
      ],
    });
    assert.equal(review.system, true);
    assert.equal(review.reasonLabel, 'Offline sale: more than the stock');
    assert.deepEqual(review.offlineChecks.map((c) => [c.label, c.items[0].till, c.items[0].server]), [
      ['Offline sale: more than the stock', '5 Units', '2 Units'],
      ['Offline sale: price differs', '₦123.45', '₦150.00'],
    ]);
  });

  it('a person\'s flag has no offline checks, and people cannot pick an offline reason', () => {
    const review = mapCreditReview(base);
    assert.equal(review.system, false);
    assert.deepEqual(review.offlineChecks, []);
    assert.equal(review.reasonLabel, 'Wrong amount');
    assert.equal(REVIEW_REASONS.some((r) => r.value.startsWith('offline_')), false);
    assert.equal(reasonLabel('offline_cashier'), 'Offline sale: cashier not allowed');
  });
});
