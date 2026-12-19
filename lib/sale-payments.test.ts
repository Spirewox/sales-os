import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isSplitSale, mapSalePayments, salePaymentSummary } from './sale-payments';
import { giveBackPartsLabel, mapGiveBackRow } from './cash-to-give-back';
import { formatKoboExact, mapPaymentReview, mapPaymentReviewRow, otherLiveParts, splitSummary, type ApiPaymentReview } from './payment-reviews';

describe('sale payment parts', () => {
  it('maps the parts of a split till sale and summarises them', () => {
    const payments = mapSalePayments([
      { method: 'Cash', amount: 2000, channel: 'manual', confirmed_by_name: 'Bisi' },
      { method: 'Transfer', amount: 3000, reference: 'FT1', channel: 'review', confirmed_by_name: 'Seun', at: '2026-12-18T10:00:00Z' },
    ]);
    assert.deepEqual(payments?.[1], { method: 'Transfer', amount: 3000, reference: 'FT1', channel: 'review', confirmedByName: 'Seun', at: '2026-12-18T10:00:00Z' });
    const sale = { paymentType: 'Mixed', payments };
    assert.equal(isSplitSale(sale), true);
    assert.equal(salePaymentSummary(sale), 'Cash ₦2,000 + Transfer ₦3,000');
  });

  it('leaves an older sale, or one paid one way, as its payment type', () => {
    assert.equal(mapSalePayments(undefined), undefined);
    assert.equal(mapSalePayments([]), undefined);
    assert.equal(salePaymentSummary({ paymentType: 'Cash' }), 'Cash');
    const one = { paymentType: 'POS', payments: mapSalePayments([{ method: 'POS', amount: 500, channel: 'nonsense' }]) };
    assert.equal(isSplitSale(one), false);
    assert.equal(one.payments?.[0].channel, undefined);
    assert.equal(salePaymentSummary(one), 'POS');
  });
});

const baseReview: ApiPaymentReview = {
  id: 'c1', sale_ref: 'T-1', created_at: null, hub_id: null, hub_name: null, cashier_name: null, customer_name: null, amount_due_kobo: 300_000,
  method: 'Transfer', reference: 'FT-A', has_photo: false, state: 'waiting', submission_count: 2, opened_at: null, updated_at: null, error: null,
  total_kobo: 1_000_000, open_submission_id: 'a', pending_decision: null, lines: [], attempts: [], can_decide: true, cannot_decide_reason: null,
  submissions: [
    { id: 'a', method: 'Transfer', amount_kobo: 300_000, reference: 'FT-A', note: null, has_photo: false, submitted_by_name: 'Bisi', submitted_at: null, decision: null, decision_reason: null, decided_by_name: null, decided_at: null },
    { id: 'b', method: 'Card', amount_kobo: 100_000, reference: 'FT-B', note: null, has_photo: false, submitted_by_name: 'Bisi', submitted_at: null, decision: null, decision_reason: null, decided_by_name: null, decided_at: null },
  ],
};

describe('payment review with split parts', () => {
  it('reads the parts, the totals and which parts this person can decide', () => {
    const review = mapPaymentReview({
      ...baseReview, due_kobo: 1_000_000, open_submission_ids: ['a', 'b'], paid_kobo: 200_000, held_kobo: 400_000, remaining_kobo: 400_000,
      submissions: baseReview.submissions.map((s) => ({ ...s, part_id: `p-${s.id}`, can_decide: s.id === 'b' })),
      parts: [
        { id: 'p-cash', method: 'Cash', channel: 'manual', amount_kobo: 200_000, status: 'confirmed', reference: null, submission_id: null, confirmed_by_name: 'Bisi', confirmed_at: null },
        { id: 'p-a', method: 'Transfer', channel: 'review', amount_kobo: 300_000, status: 'under_review', reference: 'FT-A', submission_id: 'a', confirmed_by_name: null, confirmed_at: null },
        { id: 'p-b', method: 'Card', channel: 'review', amount_kobo: 100_000, status: 'under_review', reference: 'FT-B', submission_id: 'b', confirmed_by_name: null, confirmed_at: null },
        { id: 'p-x', method: 'Transfer', channel: 'review', amount_kobo: 50_000, status: 'rejected', reference: 'BAD', submission_id: 'x', confirmed_by_name: null, confirmed_at: null },
      ],
    });
    assert.deepEqual(review.openSubmissionIds, ['a', 'b']);
    assert.deepEqual(review.submissions.map((s) => [s.partId, s.canDecide]), [['p-a', false], ['p-b', true]]);
    assert.deepEqual([review.dueKobo, review.paidKobo, review.heldKobo, review.remainingKobo], [1_000_000, 200_000, 400_000, 400_000]);
    // The other parts of part "a": the cash and the card, not the rejected one.
    assert.deepEqual(otherLiveParts(review, 'a').map((p) => p.id), ['p-cash', 'p-b']);
  });

  it('reads an API from before split payments: each submission is a part of the whole amount', () => {
    const review = mapPaymentReview({
      ...baseReview, amount_due_kobo: 1_000_000, open_submission_id: 'b',
      submissions: [{ ...baseReview.submissions[0], amount_kobo: 1_000_000, decision: 'rejected' }, { ...baseReview.submissions[1], amount_kobo: 1_000_000 }],
    });
    assert.deepEqual(review.openSubmissionIds, ['b']);
    assert.deepEqual(review.submissions.map((s) => s.canDecide), [false, true]);
    assert.deepEqual(review.parts.map((p) => p.status), ['rejected', 'under_review']);
    assert.deepEqual([review.dueKobo, review.paidKobo, review.heldKobo, review.remainingKobo], [1_000_000, 0, 1_000_000, 0]);
  });
});

describe('money to give back', () => {
  it('maps a record and says how the money was taken', () => {
    const row = mapGiveBackRow({
      id: 'g1', sale_ref: 'T-9', hub_name: 'Lekki', customer_name: null, cashier_name: 'Bisi', total_kobo: 1_000_000, amount_kobo: 450_050,
      parts: [{ method: 'Cash', amount_kobo: 400_000, reference: null, confirmed_by_name: 'Bisi' }, { method: 'Transfer', amount_kobo: 50_050, reference: 'FT', confirmed_by_name: 'Seun' }],
      cancelled_by_name: 'Seun', reason: 'Left', status: undefined, created_at: null, given_back_by_name: null, given_back_at: null, given_back_note: null,
    });
    assert.equal(row.state, 'open');
    assert.equal(giveBackPartsLabel(row.parts, formatKoboExact), 'Cash ₦4,000, Transfer ₦500.50');
    assert.equal(giveBackPartsLabel([], formatKoboExact), '-');
  });
});

describe('payment review list row of a split sale', () => {
  it('names the other parts and keeps the sale total', () => {
    const row = mapPaymentReviewRow({
      id: 'c1', sale_ref: 'T-1', created_at: null, hub_id: null, hub_name: null, cashier_name: null, customer_name: 'Mrs Atilola', amount_due_kobo: 1_296_665,
      method: 'Card', reference: null, has_photo: true, state: 'waiting', submission_count: 1, opened_at: null, updated_at: null, error: null,
      sale_total_kobo: 1_466_665, other_parts: [{ method: 'Cash', amount_kobo: 170_000, status: 'confirmed' }],
    });
    assert.equal(row.saleTotalKobo, 1_466_665);
    assert.equal(splitSummary(row), 'Split sale: Cash ₦1,700 paid');
  });

  it('says nothing for a sale paid in one part, or from an older API', () => {
    const row = mapPaymentReviewRow({
      id: 'c2', sale_ref: 'T-2', created_at: null, hub_id: null, hub_name: null, cashier_name: null, customer_name: null, amount_due_kobo: 152_000,
      method: 'Transfer', reference: null, has_photo: true, state: 'waiting', submission_count: 1, opened_at: null, updated_at: null, error: null,
    });
    assert.equal(row.saleTotalKobo, 152_000);
    assert.equal(splitSummary(row), null);
  });
});
