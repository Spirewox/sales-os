import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { changesHubMap, forgetHubMap, sharedHubMap } from './hub-map';

beforeEach(() => forgetHubMap());

const loader = (...answers: (Record<string, string> | Error)[]) => {
  const state = { calls: 0 };
  return { state, load: async () => { const a = answers[Math.min(state.calls++, answers.length - 1)]; if (a instanceof Error) throw a; return a; } };
};

test('lists that load together share one request', async () => {
  const { state, load } = loader({ a: 'Ikeja' });
  assert.deepEqual(await Promise.all([sharedHubMap(load), sharedHubMap(load)]), [{ a: 'Ikeja' }, { a: 'Ikeja' }]);
  assert.equal(state.calls, 1);
});

test('it is asked again after a minute, after a location changes, and after a failure', async () => {
  const { state, load } = loader(new Error('offline'), { a: 'Ikeja' }, { a: 'Ikeja 2' }, { a: 'Ikeja 3' });
  await assert.rejects(sharedHubMap(load, 0));
  assert.deepEqual(await sharedHubMap(load, 1), { a: 'Ikeja' });
  assert.deepEqual(await sharedHubMap(load, 59_000), { a: 'Ikeja' });
  assert.deepEqual(await sharedHubMap(load, 60_002), { a: 'Ikeja 2' });
  forgetHubMap();
  assert.deepEqual(await sharedHubMap(load, 60_003), { a: 'Ikeja 3' });
  assert.equal(state.calls, 4);
});

test('only writes to locations, sign-in and people drop it', () => {
  for (const e of ['hub', 'hub/1', 'auth/login', 'auth/logout', 'users/1']) assert.equal(changesHubMap(e), true, e);
  for (const e of ['customers', 'sales/1', 'hubris', 'inventory/stock-logs']) assert.equal(changesHubMap(e), false, e);
});
