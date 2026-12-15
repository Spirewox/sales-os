import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { contactedRecently, matchesContactFilter, parseContactFilter } from './churn-contact';

const now = Date.parse('2026-12-11T12:00:00Z');
const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();

describe('churn contact', () => {
  it('counts a contact in the last 14 days as recent', () => {
    assert.equal(contactedRecently({ lastContactAt: daysAgo(3) }, now), true);
    assert.equal(contactedRecently({ lastContactAt: daysAgo(14) }, now), true);
  });

  it('brings a customer back once 14 days pass with no purchase', () => {
    assert.equal(contactedRecently({ lastContactAt: daysAgo(15) }, now), false);
    assert.equal(contactedRecently({ lastContactAt: null }, now), false);
    assert.equal(contactedRecently({}, now), false);
  });

  it('shows those who need contact by default and never drops anyone from "all"', () => {
    const recent = { lastContactAt: daysAgo(2) }, none = { lastContactAt: null };
    assert.equal(parseContactFilter(null), 'needs');
    assert.equal(parseContactFilter('nonsense'), 'needs');
    assert.equal(matchesContactFilter(recent, 'needs', now), false);
    assert.equal(matchesContactFilter(none, 'needs', now), true);
    assert.equal(matchesContactFilter(recent, 'contacted', now), true);
    assert.equal(matchesContactFilter(none, 'contacted', now), false);
    assert.equal(matchesContactFilter(recent, 'all', now), true);
    assert.equal(matchesContactFilter(none, 'all', now), true);
  });
});
