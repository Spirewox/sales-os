import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cancelBlocker, cancelReasonError, mapUnfinishedRow, takenLabel } from './unfinished-checkouts';

const naira = (kobo: number) => `₦${(kobo / 100).toLocaleString('en-NG')}`;

const api = {
  id: 'c1', client_sale_id: 'TILL-0042', hub_name: 'Lekki', cashier_name: 'Bisi', customer_name: null,
  total_kobo: 1_000_000, due_kobo: 1_000_000, paid_kobo: 400_000, remaining_kobo: 600_000, created_at: '2026-12-18T09:00:00Z',
  parts: [{ method: 'Cash', amount_kobo: 400_000, status: 'confirmed' }, { method: 'Transfer', amount_kobo: 600_000, status: 'rejected' }],
  stale: true, moniepoint_live: false, cancel_requested: false, cancel_error: null, can_cancel: true,
};

describe('unfinished checkouts', () => {
  it('maps the API row and lists only the money taken', () => {
    const row = mapUnfinishedRow(api);
    assert.equal(row.saleRef, 'TILL-0042');
    assert.equal(row.customerName, null);
    assert.equal(row.stale, true);
    assert.equal(takenLabel(row, naira), 'Cash ₦4,000');
    assert.equal(takenLabel({ parts: [] }, naira), 'Nothing taken');
  });

  it('says why a sale cannot be cancelled yet', () => {
    const row = mapUnfinishedRow(api);
    assert.equal(cancelBlocker(row), null);
    assert.match(cancelBlocker({ ...row, moniepointLive: true })!, /Moniepoint payment in progress/);
    assert.equal(cancelBlocker({ ...row, cancelRequested: true }), 'Being cancelled');
    assert.equal(cancelBlocker({ ...row, canCancel: false }), 'Needs a payment reviewer');
  });

  it('needs a reason', () => {
    assert.equal(cancelReasonError('  '), 'Say why the sale is cancelled.');
    assert.match(cancelReasonError('x'.repeat(501))!, /under 500/);
    assert.equal(cancelReasonError('Customer left'), null);
  });
});
