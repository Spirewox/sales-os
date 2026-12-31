import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { batchStockUpdates } from './batch-stock-update';

describe('batch stock update', () => {
  it('sends the cost typed for a purchase, to the kobo', () => {
    assert.deepEqual(batchStockUpdates('PURCHASE', { rice: { quantity: 5, cost: 1200.456 }, beans: { quantity: 2 } }), [
      { item_id: 'rice', quantity: 5, unit_cost: 1200.46 },
      { item_id: 'beans', quantity: 2, unit_cost: undefined },
    ]);
  });
  for (const type of ['ADJUSTMENT', 'SALE', 'TRANSFER', 'RETURN']) {
    it(`leaves out a cost typed under Purchase once the type is ${type}`, () => {
      const [update] = batchStockUpdates(type, { rice: { quantity: -5, cost: 9999 } });
      assert.equal(update.quantity, -5);
      assert.equal(update.unit_cost, undefined);
    });
  }
  it('skips products with no quantity', () => {
    assert.deepEqual(batchStockUpdates('ADJUSTMENT', { rice: { quantity: 0, cost: 9999 } }), []);
  });
});
