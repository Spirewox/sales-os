import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { actionKindsFor, actionProblem, duplicateProblem, mapCreditReview, reasonLabel, REVIEW_REASONS, saleDateRange, SUGGESTED_ACTION, type ApiCreditReview } from './credit-reviews';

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

describe('changing a sale date', () => {
  it('is suggested for a wrong date, with or without a credit, and needs a day', () => {
    assert.equal(SUGGESTED_ACTION.wrong_date, 'change_date');
    assert.ok(actionKindsFor('sale').includes('change_date'));
    assert.ok(actionKindsFor('credit').includes('change_date'));
    assert.equal(actionProblem({ kind: 'change_date' }), 'Choose the right sale date');
    assert.equal(actionProblem({ kind: 'change_date', sale_date: '2026-12-24' }), null);
  });

  it('offers 2 weeks before the flag up to today, in Lagos days', () => {
    const now = new Date('2026-12-30T23:30:00Z');
    assert.deepEqual(saleDateRange(undefined, now), { min: '2026-12-17', max: '2026-12-31' });
    assert.deepEqual(saleDateRange('2026-12-29T16:02:00Z', now), { min: '2026-12-15', max: '2026-12-31' });
  });

  it('maps both days and the same-amount warning', () => {
    const review = mapCreditReview({ ...base, reason: 'wrong_date', advised: { kind: 'change_date', sale_date: '2026-12-24', from_date: '2026-12-25' }, same_amount_on_date: true });
    assert.deepEqual([review.advised.label, review.advised.fromDate, review.advised.saleDate, review.sameAmountOnDate], ['Change the sale date', '2026-12-25', '2026-12-24', true]);
  });
});

describe('voiding a paid till sale entered twice', () => {
  const found = { required: true, data: [{ id: 'kept', date: '2026-12-24T14:02:53Z', amount: 13650, items: 'Chicken Orobo 2.1 Kg' }] };

  it('needs one of the matching sales', () => {
    assert.equal(duplicateProblem({ kind: 'void_sale' }, found), 'Pick the sale it duplicates');
    assert.equal(duplicateProblem({ kind: 'void_sale', duplicate_of: 'another' }, found), 'Pick the sale it duplicates');
    assert.equal(duplicateProblem({ kind: 'void_sale', duplicate_of: 'kept' }, found), null);
  });

  it('cannot go ahead with no match, a confirmed Moniepoint payment, or before the sale is checked', () => {
    assert.equal(duplicateProblem({ kind: 'void_sale' }, { required: true, data: [] }), 'No matching sale to void it against');
    assert.equal(duplicateProblem({ kind: 'void_sale' }, { required: true, blocked: 'Refund it', data: [] }), 'This sale has to be refunded');
    assert.equal(duplicateProblem({ kind: 'void_sale' }, undefined), 'Checking the sale');
  });

  it('is not asked for an unpaid sale or another action', () => {
    assert.equal(duplicateProblem({ kind: 'void_sale' }, { required: false, data: [] }), null);
    assert.equal(duplicateProblem({ kind: 'other' }, undefined), null);
  });
});
