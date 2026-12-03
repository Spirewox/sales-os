import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as db from './data';
import { mockFieldValues, runMockExplore } from './explore';

const all = { inRange: () => true, inScope: () => true };
const live = db.sales.filter((s) => s.status !== 'Voided');

describe('runMockExplore', () => {
  it('sums revenue by location over the live sales in scope', () => {
    const res = runMockExplore(db, { dataset: 'sales', measure: 'revenue', groupBy: 'Location', filters: [] }, all);
    const expected = live.reduce((n, s) => n + s.amount, 0);
    assert.equal(res.measureKind, 'money');
    assert.equal(res.total, expected);
    assert.equal(res.rows.reduce((n, r) => n + r.value, 0), expected);
    assert.ok(res.rows.some((r) => r.label === 'Lagos Hub'));
    // Largest first.
    for (let i = 1; i < res.rows.length; i++) assert.ok(res.rows[i - 1].value >= res.rows[i].value);
  });

  it('sums partner payouts and the commission kept on partner sales', () => {
    const partnerSales = live.filter((s) => s.item?.partner_supplier_id);
    const payouts = runMockExplore(db, { dataset: 'sales', measure: 'partnerPayouts', groupBy: 'Location', filters: [] }, all);
    assert.equal(Math.round(payouts.total), Math.round(partnerSales.reduce((n, s) => n + (s.item?.partner_payout ?? 0), 0)));
    const commission = runMockExplore(db, { dataset: 'sales', measure: 'commission', groupBy: 'Location', filters: [] }, all);
    assert.equal(Math.round(commission.total), Math.round(partnerSales.reduce((n, s) => n + s.amount - (s.item?.partner_payout ?? 0), 0)));
    assert.ok(commission.total > 0);
  });

  it('counts orders and keeps to the location scope', () => {
    const inScope = (h: string | null | undefined) => h === 'hub_lagos';
    const res = runMockExplore(db, { dataset: 'sales', measure: 'orders', groupBy: 'Location', filters: [] }, { ...all, inScope });
    assert.equal(res.measureKind, 'number');
    assert.deepEqual(res.rows.map((r) => r.label), ['Lagos Hub']);
    assert.equal(res.rows[0].value, live.filter((s) => s.hub === 'hub_lagos').length);
  });

  it('applies a filter on another field', () => {
    const res = runMockExplore(db, { dataset: 'sales', measure: 'orders', groupBy: 'Location', filters: [{ field: 'PaymentType', multi: false, values: ['Cash'] }] }, all);
    assert.equal(res.total, live.filter((s) => s.payment_type === 'Cash').length);
  });

  it('orders days of the week from Sunday', () => {
    const res = runMockExplore(db, { dataset: 'sales', measure: 'orders', groupBy: 'DayOfWeek', filters: [] }, all);
    const order = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const idx = res.rows.map((r) => order.indexOf(r.key));
    assert.deepEqual(idx, [...idx].sort((a, b) => a - b));
  });

  it('answers no rows for a dataset the mock does not model', () => {
    const res = runMockExplore(db, { dataset: 'inventory', measure: 'stock', groupBy: 'Category', filters: [] }, all);
    assert.deepEqual(res.rows, []);
    assert.equal(res.total, 0);
  });

  it('totals an average over all sales, not the sum of each group', () => {
    const res = runMockExplore(db, { dataset: 'sales', measure: 'aov', groupBy: 'Location', filters: [] }, all);
    const expected = live.reduce((n, s) => n + s.amount, 0) / live.length;
    assert.equal(Math.round(res.total), Math.round(expected));
  });

  it('counts each customer once in the total', () => {
    const res = runMockExplore(db, { dataset: 'sales', measure: 'customers', groupBy: 'Location', filters: [] }, all);
    const ids = new Set(live.map((s) => (typeof s.customer === 'string' ? s.customer : (s.customer as { _id?: string } | null)?._id) ?? s.customer_name));
    assert.equal(res.total, ids.size);
  });
});


describe('mockFieldValues', () => {
  it('lists each payment type once, sorted', () => {
    const values = mockFieldValues(db, { dataset: 'sales', field: 'PaymentType' }, all);
    assert.deepEqual(values, [...new Set(live.map((s) => s.payment_type))].sort());
  });
  it('lists nothing for a dataset the mock does not model', () => {
    assert.deepEqual(mockFieldValues(db, { dataset: 'inventory', field: 'Category' }, all), []);
  });
});

describe('more Sales measures', () => {
  const run = (measure: string, groupBy = 'Location') => runMockExplore(db, { dataset: 'sales', measure, groupBy, filters: [] }, all);
  const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

  it('splits revenue into credit and cash sales', () => {
    const credit = run('creditSales').total;
    const cash = run('cashSales').total;
    assert.ok(credit > 0 && cash > 0);
    assert.equal(Math.round(credit + cash), Math.round(sum(live.map((s) => s.amount))));
    assert.equal(Math.round(credit), Math.round(sum(live.filter((s) => s.payment_mode !== 'Full Payment').map((s) => s.amount))));
  });

  it('costs the goods sold from each line', () => {
    assert.equal(Math.round(run('cost').total), Math.round(sum(live.map((s) => (s.item?.quantity ?? 0) * (s.item?.unit_cost ?? 0)))));
  });

  it('works the margin over all sales, not by adding each group', () => {
    const margin = run('marginPct');
    assert.equal(margin.measureKind, 'number');
    const expected = (sum(live.map((s) => s.profit_amount ?? 0)) / sum(live.map((s) => s.amount))) * 100;
    assert.equal(Math.round(margin.total * 10), Math.round(expected * 10));
  });

  it('averages the price per unit, the units per order and the revenue per customer', () => {
    const units = sum(live.map((s) => s.item?.quantity ?? 0));
    const revenue = sum(live.map((s) => s.amount));
    assert.equal(Math.round(run('avgPrice').total), Math.round(revenue / units));
    assert.equal(Math.round(run('unitsPerOrder').total * 100), Math.round((units / live.length) * 100));
    assert.ok(run('revPerCustomer').total > 0);
  });

  it('counts each product once', () => {
    assert.equal(run('products').total, new Set(live.map((s) => s.item?.product_name ?? s.product_details)).size);
  });
});
