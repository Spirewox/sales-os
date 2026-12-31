import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GIVE_BACK_FILTERS, GIVE_BACK_STATE_LABEL, giveBackWhy, mapGiveBackRow, type ApiGiveBackRow } from './cash-to-give-back';
import { formatKoboExact, mapPaymentReview, mapPaymentReviewRow, overpaidLabel, type ApiPaymentReview, type ApiPaymentReviewRow } from './payment-reviews';

/**
 * A transfer or card a little over what was owed (crm-pos-be specs/pos-overpayment.md). Mrs Atilola: a
 * ₦14,666.65 sale, ₦1,700 cash, and ₦13,000 sent by card for the ₦12,966.65 still to pay.
 */
const row: ApiPaymentReviewRow = {
  id: 'c1', sale_ref: 'T-1', created_at: null, hub_id: null, hub_name: null, cashier_name: 'Bisi', customer_name: 'Mrs Atilola', amount_due_kobo: 1_296_665,
  method: 'Card', reference: 'POS-1', has_photo: false, state: 'waiting', submission_count: 1, opened_at: null, updated_at: null, error: null,
  sale_total_kobo: 1_466_665, other_parts: [{ method: 'Cash', amount_kobo: 170_000, status: 'confirmed' }], overpaid_kobo: 3_335, sent_kobo: 1_300_000,
};

describe('an overpaid transfer or card in payment review', () => {
  it('shows the list row what was sent and how much is overpaid', () => {
    const mapped = mapPaymentReviewRow(row);
    assert.deepEqual([mapped.amountDueKobo, mapped.overpaidKobo, mapped.sentKobo], [1_296_665, 3_335, 1_300_000]);
    assert.equal(overpaidLabel(mapped.overpaidKobo), '₦33.35 overpaid');
  });

  it('reads an older API, or an ordinary part, as not overpaid', () => {
    const { overpaid_kobo: _o, sent_kobo: _s, ...older } = row;
    const mapped = mapPaymentReviewRow(older);
    assert.deepEqual([mapped.overpaidKobo, mapped.sentKobo], [0, 1_296_665]);
    assert.equal(overpaidLabel(0), null);
  });

  it('shows the drawer the overpaid amount on the submission and on its part', () => {
    const review = mapPaymentReview({
      ...row, total_kobo: 1_466_665, open_submission_id: 's1', due_kobo: 1_466_665, paid_kobo: 170_000, held_kobo: 1_296_665, remaining_kobo: 0,
      pending_decision: null, lines: [], attempts: [], can_decide: true, cannot_decide_reason: null,
      submissions: [{ id: 's1', method: 'Card', amount_kobo: 1_296_665, overpaid_kobo: 3_335, reference: 'POS-1', note: null, has_photo: false,
        submitted_by_name: 'Bisi', submitted_at: null, decision: null, decision_reason: null, decided_by_name: null, decided_at: null, part_id: 'p-card', can_decide: true }],
      parts: [{ id: 'p-card', method: 'Card', channel: 'review', amount_kobo: 1_296_665, overpaid_kobo: 3_335, status: 'under_review', reference: 'POS-1',
        submission_id: 's1', confirmed_by_name: null, confirmed_at: null }],
    } satisfies ApiPaymentReview);
    assert.equal(review.submissions[0].overpaidKobo, 3_335);
    assert.equal(review.parts[0].overpaidKobo, 3_335);
  });
});

const overpaid: ApiGiveBackRow = {
  id: 'g1', sale_ref: 'T-1', hub_name: 'Lekki', customer_name: 'Mrs Atilola', cashier_name: 'Bisi', total_kobo: 1_466_665, amount_kobo: 3_335,
  parts: [{ method: 'Card', amount_kobo: 3_335, sent_kobo: 1_300_000, reference: 'POS-1', confirmed_by_name: 'Grace' }],
  cancelled_by_name: null, reason: null, status: 'open', created_at: null, given_back_by_name: null, given_back_at: null, given_back_note: null,
  origin: 'overpaid', can_keep: true, approved_by_name: 'Grace',
};

describe('an overpayment on money to give back', () => {
  it('is marked overpaid, says why, and can be kept for the customer', () => {
    const mapped = mapGiveBackRow(overpaid);
    assert.equal(mapped.origin, 'overpaid');
    assert.equal(mapped.canKeep, true);
    assert.equal(mapped.parts[0].sentKobo, 1_300_000);
    assert.equal(giveBackWhy(mapped, formatKoboExact), 'Overpaid: Card ₦13,000 for ₦12,966.65 owed, approved by Grace');
  });

  it('names the cashier for cash, which nobody approves', () => {
    const mapped = mapGiveBackRow({ ...overpaid, approved_by_name: null, parts: [{ method: 'Cash', amount_kobo: 6_670, sent_kobo: 2_940_000, reference: null, confirmed_by_name: 'Alade' }] });
    assert.equal(giveBackWhy(mapped, formatKoboExact), 'Overpaid: Cash ₦29,400 for ₦29,333.30 owed, recorded by Alade');
  });

  it('reads a record from before overpayments as a cancelled sale', () => {
    const { origin: _o, can_keep: _c, approved_by_name: _a, ...older } = overpaid;
    const mapped = mapGiveBackRow({ ...older, reason: 'Left', cancelled_by_name: 'Seun' });
    assert.deepEqual([mapped.origin, mapped.canKeep], ['cancelled', false]);
    assert.equal(giveBackWhy(mapped, formatKoboExact), 'Cancelled: Left, Seun');
  });

  it('has a kept state to filter by and show', () => {
    assert.equal(mapGiveBackRow({ ...overpaid, status: 'kept', can_keep: false }).state, 'kept');
    assert.equal(GIVE_BACK_STATE_LABEL.kept, 'Kept for the customer');
    assert.ok(GIVE_BACK_FILTERS.some((f) => f.value === 'kept'));
  });
});
