import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mapPaymentReview, mapPaymentReviewRow, type ApiPaymentReview } from './payment-reviews';

const row = {
  id: 'c1', sale_ref: 'TILL-0060', created_at: '2026-12-18T09:00:00Z', hub_id: 'h1', hub_name: 'Lekki', cashier_name: 'Bisi', customer_name: null,
  amount_due_kobo: 300_000, method: 'Card', reference: null, has_photo: false, state: 'waiting' as const, submission_count: 1,
  opened_at: '2026-12-18T10:00:00Z', updated_at: '2026-12-18T10:00:00Z', error: null,
};

describe('payment reviews: offline payments (offline mode phase 4)', () => {
  it('maps the Offline tag, the time the till took it and a photo still on the till', () => {
    const mapped = mapPaymentReviewRow({ ...row, offline: true, recorded_at: '2026-12-18T08:30:00Z', photo_pending: true });
    assert.equal(mapped.offline, true);
    assert.equal(mapped.recordedAt, '2026-12-18T08:30:00Z');
    assert.equal(mapped.photoPending, true);
  });

  it('treats an API without the fields as an online payment', () => {
    const mapped = mapPaymentReviewRow(row);
    assert.equal(mapped.offline, false); assert.equal(mapped.recordedAt, null); assert.equal(mapped.photoPending, false);
  });

  it('maps each submission\'s offline fields', () => {
    const review: ApiPaymentReview = {
      ...row, offline: true, recorded_at: '2026-12-18T08:30:00Z', total_kobo: 500_000, open_submission_id: 's1', pending_decision: null,
      submissions: [{ id: 's1', method: 'Card', amount_kobo: 300_000, reference: null, note: null, has_photo: false, submitted_by_name: 'Bisi', submitted_at: '2026-12-18T10:00:00Z',
        decision: null, decision_reason: null, decided_by_name: null, decided_at: null, offline: true, recorded_at: '2026-12-18T08:30:00Z', photo_pending: true }],
      lines: [], attempts: [], can_decide: true, cannot_decide_reason: null,
    };
    const [s] = mapPaymentReview(review).submissions;
    assert.equal(s.offline, true); assert.equal(s.recordedAt, '2026-12-18T08:30:00Z'); assert.equal(s.photoPending, true);
  });
});
