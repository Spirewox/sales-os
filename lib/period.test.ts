import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { comparisonLabel, inPeriod, parsePeriod, periodLabel, periodRange, periodToParams, previousRange } from './period';

const ytd = { preset: 'ytd' } as const;
const at = (iso: string) => new Date(iso);

describe('year to date', () => {
  it('runs from 1 January to today', () => {
    assert.deepEqual(periodRange(ytd, at('2027-03-14T12:00:00Z')), { from: '2027-01-01', to: '2027-03-14' });
  });

  it('starts the new year at midnight in Lagos, an hour before UTC', () => {
    assert.deepEqual(periodRange(ytd, at('2026-12-31T22:30:00Z')), { from: '2026-01-01', to: '2026-12-31' });
    assert.deepEqual(periodRange(ytd, at('2026-12-31T23:30:00Z')), { from: '2027-01-01', to: '2027-01-01' });
  });

  it('is compared with the same dates last year', () => {
    assert.deepEqual(previousRange(ytd, at('2027-03-14T12:00:00Z')), { from: '2026-01-01', to: '2026-03-14' });
    assert.equal(comparisonLabel(ytd), 'vs same dates last year');
  });

  it('compares 29 February with 28 February', () => {
    assert.deepEqual(previousRange(ytd, at('2028-02-29T12:00:00Z')), { from: '2027-01-01', to: '2027-02-28' });
  });

  it('holds this year and nothing from last December', () => {
    const now = at('2027-03-14T12:00:00Z');
    assert.equal(inPeriod('2027-01-01', ytd, now), true);
    assert.equal(inPeriod('2026-12-31', ytd, now), false);
  });

  it('survives the URL and has one name', () => {
    const params = new URLSearchParams({ period: periodToParams(ytd).period! });
    assert.deepEqual(parsePeriod(params), { preset: 'ytd' });
    assert.equal(periodLabel(ytd), 'Year to date');
  });
});

it('other periods are still compared with the equally long period before', () => {
  assert.deepEqual(previousRange({ preset: '7d' }, at('2027-03-14T12:00:00Z')), { from: '2027-03-01', to: '2027-03-07' });
  assert.equal(comparisonLabel({ preset: '7d' }), undefined);
});
