import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePortalSession, portalPersonaForEmail } from './portal-session';

test('mock portal personas', () => {
  assert.equal(portalPersonaForEmail('partner@x.ng'), 'partner');
  assert.equal(portalPersonaForEmail(' Supplier@x.ng'), 'supplier');
  assert.equal(portalPersonaForEmail('admin@x.ng'), null);
});

test('a portal session is a portal user id, never a staff session value', () => {
  assert.equal(parsePortalSession('pu_1'), 'pu_1');
  assert.equal(parsePortalSession('1'), null);
  assert.equal(parsePortalSession('multi'), null);
  assert.equal(parsePortalSession(null), null);
});

test('I2 a 401 from the portal ends the portal session', async () => {
  const { portalSessionEnded } = await import('./portal-session');
  assert.equal(portalSessionEnded(Object.assign(new Error('x'), { status: 401 })), true);
  assert.equal(portalSessionEnded(Object.assign(new Error('x'), { status: 500 })), false);
  assert.equal(portalSessionEnded(new Error('x')), false);
});
