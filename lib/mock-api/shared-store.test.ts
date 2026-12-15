import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as data from './data';
import { loadShared, saveShared, type SharedDb } from './shared-store';

const storage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
/** One browser tab's own copy of the sample data. */
const tab = (): SharedDb => ({ proposals: structuredClone(data.proposals), products: data.products.map((p) => ({ ...p })), notifications: [] });
const notice = (id: string, type = 'supplier.product_offered') => ({ _id: id, type, title: 't', body: 'b', link: '/', critical: false, readAt: null, createdAt: '' });

describe('two open tabs share offers', () => {
  it('carries offers, the products they became, changed rates and alerts to the other tab', () => {
    const s = storage();
    const portal = tab(), staff = tab();
    portal.proposals[0].status = 'accepted';
    portal.proposals.push({ ...portal.proposals[0], id: 'prop_new' });
    portal.products.push({ ...portal.products[0], _id: 'prod_new' });
    portal.products.find((p) => p._id === 'prod_p1')!.commission_pct = 33;
    portal.notifications.push(notice('n1'), notice('n2', 'supplier.bank_changed'));
    saveShared(portal, s, '2026-12-15');
    const list = staff.proposals;
    loadShared(staff, s, '2026-12-15');
    assert.equal(staff.proposals, list, 'the same array, since other modules hold it');
    assert.equal(staff.proposals[0].status, 'accepted');
    assert.ok(staff.proposals.some((p) => p.id === 'prop_new'));
    assert.ok(staff.products.some((p) => p._id === 'prod_new'));
    assert.equal(staff.products.find((p) => p._id === 'prod_p1')!.commission_pct, 33);
    assert.deepEqual(staff.notifications.map((n) => n._id), ['n1'], 'only offer alerts are shared');
    // Loading again adds nothing twice.
    loadShared(staff, s, '2026-12-15');
    assert.equal(staff.products.filter((p) => p._id === 'prod_new').length, 1);
    assert.equal(staff.notifications.length, 1);
  });

  it('starts fresh the next day, and ignores broken storage', () => {
    const s = storage();
    const a = tab();
    a.proposals.length = 0;
    saveShared(a, s, '2026-12-15');
    const b = tab();
    loadShared(b, s, '2026-12-16');
    assert.equal(b.proposals.length, data.proposals.length);
    loadShared(b, { getItem: () => '{nope', setItem: () => {} }, '2026-12-16');
    assert.equal(b.proposals.length, data.proposals.length);
  });
});
