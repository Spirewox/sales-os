import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hasOutlet, kitchensOnly, locationsFor, locationTypeLabel, outletsOnly } from './location-kinds';
import type { Hub } from '@/types';

const loc = (id: string, locationType: Hub['locationType']) => ({ id, name: id, isActive: true, locationType, createdDate: '2026-01-01' }) as Hub;
const ALL = [loc('ikeja', 'hub'), loc('lekki', 'rsp'), loc('lagos-kitchen', 'kitchen')];
const ids = (hs: Hub[]) => hs.map((h) => h.id);

describe('location kinds', () => {
  it('keeps Kitchens out of Outlet-only pickers (POS, RSP parent, manual sale)', () => {
    assert.deepEqual(ids(outletsOnly(ALL)), ['ikeja', 'lekki']);
    assert.deepEqual(ids(locationsFor('outlets', ALL)), ['ikeja', 'lekki']);
  });
  it('keeps Kitchens in stock and finance pickers', () => {
    assert.deepEqual(ids(locationsFor('stock', ALL)), ['ikeja', 'lekki', 'lagos-kitchen']);
  });
  it('offers only Kitchens where a Kitchen job or kitchen settings need one', () => {
    assert.deepEqual(ids(kitchensOnly(ALL)), ['lagos-kitchen']);
  });
  it('says someone who works only at a Kitchen has no Outlet to record a manual sale at', () => {
    assert.equal(hasOutlet([loc('lagos-kitchen', 'kitchen')]), false);
    assert.equal(hasOutlet([loc('lagos-kitchen', 'kitchen'), loc('ikeja', 'hub')]), true);
    assert.equal(hasOutlet([loc('lekki', 'rsp')]), true);
  });
  it('labels each location type', () => {
    assert.deepEqual(['hub', 'rsp', 'kitchen', undefined].map(locationTypeLabel), ['Hub', 'RSP', 'Kitchen', 'Hub']);
  });
});
