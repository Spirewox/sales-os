import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ApiCreditRecord } from '@/types/api';
import { mapCreditRecord, splitArchived } from './credit-mappers';
import { actionKindsFor, actionProblem, SUGGESTED_ACTION } from './credit-reviews';

const credit = (id: string, over: Partial<ApiCreditRecord> = {}): ApiCreditRecord => ({
  id, customer_id: 'c1', customer_name: 'Tunde', sale: null, original_amount: 25_000, amount_owed: 20_000, date_issued: '2026-08-01', due_date: '2026-09-01',
  status: 'Overdue', extension_count: 0, payments: [], due_date_extensions: [], ...over,
});

describe('an archived credit', () => {
  it('is kept apart from what is being collected, with who archived it and why', () => {
    const rows = [
      credit('working', { amount_owed: 3_000, status: 'Pending' }),
      credit('old', { archived_at: '2026-12-31T09:00:00.000Z', archived_by_name: 'Grace', archive_reason: 'Moved to Abuja' }),
      credit('cleared', { amount_owed: 0, status: 'Clear', archived_at: '2026-12-30T09:00:00.000Z' }),
    ].map(mapCreditRecord);
    const { working, archived, archivedTotal } = splitArchived(rows);
    assert.deepEqual([working.map((c) => c.id), archived.map((c) => c.id), archivedTotal], [['working'], ['old'], 20_000]);
    assert.deepEqual(archived[0].archived, { on: '2026-12-31', byName: 'Grace', reason: 'Moved to Abuja' });
    assert.equal(working[0].archived, null);
  });

  it('is asked for on a credit, never on a sale with nothing owed', () => {
    assert.equal(SUGGESTED_ACTION.not_collecting, 'archive');
    assert.ok(actionKindsFor('credit').includes('archive'));
    assert.ok(!actionKindsFor('sale').includes('archive'));
    assert.equal(actionProblem({ kind: 'archive' }), null);
  });
});
