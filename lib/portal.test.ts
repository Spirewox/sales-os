import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deliveryShare, findForbiddenKeys, inviteError, inviteState, portalUserLabel, priceComparison, splitByShare, upfrontSafe } from './portal';

test('finds forbidden keys anywhere in a response', () => {
  assert.deepEqual(findForbiddenKeys({ rows: [{ product: 'x', customer: 'Bisi' }], meta: { agent: { full_name: 'T' } } }), ['rows.0.customer', 'meta.agent']);
  assert.deepEqual(findForbiddenKeys({ rows: [{ product: 'x', units: 2 }] }), []);
});

test('pay up front responses hold no sales money', () => {
  assert.deepEqual(upfrontSafe({ products: [{ units: 3, salesValue: 9000 }] }), ['products.0.salesValue']);
  assert.deepEqual(upfrontSafe({ products: [{ units: 3 }] }), []);
});

test('price comparison', () => {
  assert.deepEqual(priceComparison(4000, [4200, 3900]), { own: 4000, lowestOther: 3900, position: 'higher' });
  assert.deepEqual(priceComparison(4000, [4000.5]), { own: 4000, lowestOther: 4000.5, position: 'same' });
  assert.deepEqual(priceComparison(4000, []), { own: 4000, lowestOther: null, position: 'none' });
  assert.equal(priceComparison(3500, [4000]).position, 'lower');
});

test('delivery share and split', () => {
  assert.deepEqual(deliveryShare({ a: 60, b: 40 }, 'a'), { share: 0.6, shared: true });
  assert.deepEqual(deliveryShare({ a: 10 }, 'a'), { share: 1, shared: false });
  assert.deepEqual(deliveryShare({ b: 10 }, 'a'), { share: 0, shared: true });
  assert.equal(splitByShare(25, 0.6), 15);
  assert.equal(splitByShare(7, 1 / 3), 2.33);
});

test('invite state: 7 days, used, removed', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  assert.equal(inviteState({ status: 'invited', invitedAt: '2026-12-04T12:00:00Z' }, now), 'valid');
  assert.equal(inviteState({ status: 'invited', invitedAt: '2026-12-02T12:00:00Z' }, now), 'expired');
  assert.equal(inviteState({ status: 'active', invitedAt: '2026-12-09T12:00:00Z', usedAt: '2026-12-09T13:00:00Z' }, now), 'used');
  assert.equal(inviteState({ status: 'removed', invitedAt: '2026-12-09T12:00:00Z' }, now), 'removed');
});

test('invite form errors', () => {
  assert.equal(inviteError({ name: '', email: 'a@b.ng' }, []), 'Enter their name.');
  assert.equal(inviteError({ name: 'Ade', email: 'nope' }, []), 'Enter a valid email.');
  assert.equal(inviteError({ name: 'Ade', email: 'ADE@farm.ng' }, [{ email: 'ade@farm.ng', status: 'active' }]), 'This person already has access.');
  assert.equal(inviteError({ name: 'Ade', email: 'ade@farm.ng' }, [{ email: 'ade@farm.ng', status: 'removed' }]), null);
});

test('portal user label', () => {
  assert.equal(portalUserLabel({ status: 'invited', invitedAt: '2026-12-04T12:00:00Z' }, new Date('2026-12-06T12:00:00Z')), 'Invited, link expires 11 Dec');
  assert.equal(portalUserLabel({ status: 'invited', invitedAt: '2026-12-01T12:00:00Z' }, new Date('2026-12-10T12:00:00Z')), 'Invite expired');
  assert.equal(portalUserLabel({ status: 'active', invitedAt: '2026-12-01T12:00:00Z' }, new Date()), 'Active');
  assert.equal(portalUserLabel({ status: 'removed', invitedAt: '2026-12-01T12:00:00Z' }, new Date()), 'Removed');
});

test('the cheapest other supplier is named; ties take the first', async () => {
  const { cheapestOther } = await import('./portal');
  assert.deepEqual(cheapestOther([{ price: 4200, supplier: 'A' }, { price: 3900, supplier: 'B' }, { price: 3900, supplier: 'C' }]), { price: 3900, supplier: 'B' });
  assert.equal(cheapestOther([]), null);
  assert.equal(cheapestOther([{ price: 0, supplier: 'A' }]), null);
});
