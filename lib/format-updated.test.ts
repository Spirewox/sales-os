import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatUpdatedAgo } from './format';

test('says how fresh figures are', () => {
  const now = Date.parse('2026-12-01T10:00:00Z');
  assert.equal(formatUpdatedAgo('2026-12-01T09:59:40Z', now), 'Updated just now');
  assert.equal(formatUpdatedAgo('2026-12-01T09:55:00Z', now), 'Updated 5 min ago');
  assert.match(formatUpdatedAgo('2026-12-01T07:30:00Z', now) ?? '', /^Updated 1 Dec, 08:30$/);
  assert.equal(formatUpdatedAgo(undefined, now), null);
  assert.equal(formatUpdatedAgo('nope', now), null);
});
