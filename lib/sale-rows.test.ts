import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ApiSale } from '@/types/api';
import type { Sale } from '@/types';
import { mapSaleItems, saleRows } from './sale-rows';

const line = (product_name: string, quantity: number, unit: string, amount: number, extra = {}) => ({ product_name, quantity, unit, unit_price: amount / quantity, amount, amount_paid: amount, ...extra });
const api = {
  _id: 's1', customer: 'c1', customer_name: 'Egret Media', amount: 207775, amount_paid: 207775, date: '2026-12-28T17:20:09Z', agent: 'a1', agent_name: 'Till', status: 'Paid',
  item: { product_name: 'Chicken Drumstick', quantity: 0.119, unit: 'Carton' },
  lines: [line('Chicken Drumstick', 2, 'Carton', 112000), line('Chicken Breast', 1, 'Carton', 63000), line('Titus', 3.45, 'Kg', 32775)],
} as unknown as ApiSale;

const mapSale = (s: ApiSale) => ({ id: s._id, customerName: s.customer_name, amount: s.amount, amountPaid: s.amount_paid, ...mapSaleItems(s) }) as Sale;

describe('saleRows', () => {
  it('lists each product of a sale with its own amount', () => {
    const rows = saleRows(mapSale(api));
    assert.deepEqual(rows.map((r) => [r.rowId, r.id, r.customerName, r.item?.productName, r.item?.quantity, r.amount, r.amountPaid, r.part?.number]), [
      ['s1:0', 's1', 'Egret Media', 'Chicken Drumstick', 2, 112000, 112000, 1],
      ['s1:1', 's1', 'Egret Media', 'Chicken Breast', 1, 63000, 63000, 2],
      ['s1:2', 's1', 'Egret Media', 'Titus', 3.45, 32775, 32775, 3],
    ]);
  });
  it('leaves out products the filter does not ask for', () => {
    const rows = saleRows(mapSale({ ...api, lines: api.lines!.map((l) => (l.product_name === 'Titus' ? l : { ...l, matches: false })) }));
    assert.deepEqual(rows.map((r) => r.item?.productName), ['Titus']);
  });
  it('shows one product from several batches as one row, with the whole quantity', () => {
    const [row, ...more] = saleRows(mapSale({ ...api, lines: [api.lines![0]], amount: 112000 }));
    assert.equal(more.length, 0);
    assert.deepEqual([row.item?.quantity, row.amount, row.part], [2, 112000, undefined]);
  });
  it('names every product where a sale takes one line', () => {
    assert.equal(mapSale(api).productDetails, '2 Carton of Chicken Drumstick, 1 Carton of Chicken Breast, 3.45 Kg of Titus');
  });
});
