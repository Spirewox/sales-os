import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { batchQuantityProblem, batchStockUpdates } from './batch-stock-update';

const quantities = (type: string, typed: number) => batchStockUpdates(type, { rice: { quantity: typed } }).map((u) => u.quantity);

describe('batch stock update', () => {
  it('sends the cost typed for a purchase, to the kobo', () => {
    assert.deepEqual(batchStockUpdates('PURCHASE', { rice: { quantity: 5, cost: 1200.456 }, beans: { quantity: 2 } }), [
      { item_id: 'rice', quantity: 5, unit_cost: 1200.46 },
      { item_id: 'beans', quantity: 2, unit_cost: undefined },
    ]);
  });
  for (const type of ['ADJUSTMENT', 'SALE', 'TRANSFER', 'RETURN']) {
    it(`leaves out a cost typed under Purchase once the type is ${type}`, () => {
      const [update] = batchStockUpdates(type, { rice: { quantity: 5, cost: 9999 } });
      assert.equal(update.unit_cost, undefined);
    });
  }
  it('skips products with no quantity', () => {
    assert.deepEqual(batchStockUpdates('ADJUSTMENT', { rice: { quantity: 0, cost: 9999 } }), []);
  });
  it('takes stock out for a sale or transfer, with or without a minus typed', () => {
    assert.deepEqual([quantities('SALE', 5), quantities('SALE', -5), quantities('TRANSFER', 5), quantities('TRANSFER', -5)], [[-5], [-5], [-5], [-5]]);
  });
  it('sends purchases, returns and adjustments as typed', () => {
    assert.deepEqual([quantities('PURCHASE', 5), quantities('RETURN', 5), quantities('ADJUSTMENT', 5), quantities('ADJUSTMENT', -5)], [[5], [5], [5], [-5]]);
  });
});

describe('batch quantity problem', () => {
  it('refuses a minus on a purchase or return', () => {
    assert.equal(batchQuantityProblem('PURCHASE', -1, 10), 'A purchase can\'t be a minus. Use Adjustment to take stock out.');
    assert.equal(batchQuantityProblem('RETURN', -1, 10), 'A return can\'t be a minus. Use Adjustment to take stock out.');
  });
  it('refuses taking out more than is on hand', () => {
    assert.equal(batchQuantityProblem('SALE', 11, 10), 'More than is on hand');
    assert.equal(batchQuantityProblem('TRANSFER', -11, 10), 'More than is on hand');
    assert.equal(batchQuantityProblem('ADJUSTMENT', -11, 10), 'More than is on hand');
  });
  it('accepts everything else', () => {
    assert.deepEqual(
      [batchQuantityProblem('SALE', 10, 10), batchQuantityProblem('ADJUSTMENT', 11, 10), batchQuantityProblem('PURCHASE', 11, 0), batchQuantityProblem('RETURN', 0, 0), batchQuantityProblem('SALE', 0, 0)],
      [null, null, null, null, null],
    );
  });
});
