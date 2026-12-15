import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { partnerProducts } from './partner-products';

const item = (id: string, sku: string, over = {}) => ({ id, sku, name: sku, currentStock: 5, partnerSupplierId: 'sup_1', isActive: true, ...over });
const log = (itemId: string, quantity: number, type = 'CONSIGNMENT_IN') => ({ itemId, quantity, type });

describe("a partner's products in the supplier drawer", () => {
  it('gives one row per SKU, with its deliveries and quantity received', () => {
    const { rows } = partnerProducts('sup_1', [item('a', 'FIS-1'), item('b', 'FIS-1', { currentStock: 3 }), item('c', 'FIS-2')], [log('a', 10), log('b', 4), log('a', -2, 'CONSIGNMENT_RETURN')]);
    assert.deepEqual(rows.map((r) => [r.item.sku, r.stock, r.deliveries, r.received, r.returned]), [['FIS-1', 8, 2, 14, 2], ['FIS-2', 5, 0, 0, 0]]);
    assert.deepEqual(rows[0].ids, ['a', 'b']);
  });

  it('keeps an archived product they delivered, and leaves out one they never did', () => {
    const { rows } = partnerProducts('sup_1', [item('a', 'OLD-1', { isActive: false }), item('b', 'OLD-2', { isActive: false })], [log('a', 10)]);
    assert.deepEqual(rows.map((r) => r.item.sku), ['OLD-1']);
  });

  it('keeps what we bought from them before they became a partner', () => {
    const before = log('own', 20, 'PURCHASE');
    const r = partnerProducts('sup_1', [item('a', 'FIS-1'), item('own', 'COW-1', { partnerSupplierId: undefined })], [log('a', 10), before]);
    assert.deepEqual(r.bought, [before]);
    assert.deepEqual(r.rows.map((x) => x.item.sku), ['FIS-1']);
  });
});
