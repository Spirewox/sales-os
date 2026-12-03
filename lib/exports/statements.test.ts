import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCsv } from '../export';
import { STATEMENT_EXPORT_COLUMNS, statementTitle } from './statements';
import type { StatementLine } from '../partner-suppliers';

const line = (o: Partial<StatementLine>): StatementLine => ({
  kind: 'sale', date: '2026-11-03T10:00:00Z', saleId: 'sale_p1', productId: 'p1', productName: 'Smoked catfish', quantity: 2, unit: 'Kg',
  shelfPrice: 7500, salesValue: 15000, commissionPct: 15, commission: 2250, payout: 12750, location: 'Lagos Hub', ...o,
});

describe('STATEMENT_EXPORT_COLUMNS', () => {
  it('has the agreed headers', () => {
    assert.deepEqual(STATEMENT_EXPORT_COLUMNS.map((c) => c.header), [
      'Date', 'Type', 'Sale', 'Product', 'Quantity', 'Unit', 'Shelf price', 'Sales value', 'Commission %', 'Commission', 'Payout', 'Location', 'Note',
    ]);
  });
  it('names each kind of line and keeps payout a number', () => {
    const type = STATEMENT_EXPORT_COLUMNS.find((c) => c.header === 'Type')!;
    assert.equal(type.value(line({})), 'Sale');
    assert.equal(type.value(line({ kind: 'loss' })), 'Loss');
    assert.equal(type.value(line({ kind: 'adjustment' })), 'Adjustment');
    const cells = buildCsv(STATEMENT_EXPORT_COLUMNS, [line({})]).split('\r\n')[1].split(',');
    assert.equal(cells[10], '"12750"');
  });
  it('marks a till credit sale without consent in the note', () => {
    const note = STATEMENT_EXPORT_COLUMNS.find((c) => c.header === 'Note')!;
    assert.equal(note.value(line({ flag: 'credit_without_consent' })), 'Credit sale without partner consent');
  });
});

describe('statementTitle', () => {
  it('names the partner and the month', () => {
    assert.equal(statementTitle('Ade Farms', '2026-11'), 'Ade Farms statement, November 2026');
  });
});
