import assert from 'node:assert/strict';
import test from 'node:test';
import { otherPhonesForApi, otherPhonesProblem } from './other-phones';

test('accepts other numbers, ignoring empty rows', () => {
  assert.equal(otherPhonesProblem([], '08060000001'), null);
  assert.equal(otherPhonesProblem(['0907 000 0002', ' '], '08060000001'), null);
  assert.deepEqual(otherPhonesForApi([' 0907 000 0002 ', ' ']), ['0907 000 0002']);
});

test('refuses a number twice, however it is written, and anything that is not a number', () => {
  assert.match(otherPhonesProblem(['+2348060000001'], '08060000001')!, /listed twice/);
  assert.match(otherPhonesProblem(['09070000002', '0907-000-0002'], '')!, /listed twice/);
  assert.match(otherPhonesProblem(['abc'], '08060000001')!, /not a valid phone number/);
});
