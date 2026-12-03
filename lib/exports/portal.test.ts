import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PORTAL_PRODUCT_COLUMNS, portalDeliveryColumns, portalPerformanceColumns } from './portal';

const headers = (cols: { header: string }[]) => cols.map((c) => c.header);

describe('portal exports', () => {
  it('give a pay up front supplier no sales value', () => {
    assert.ok(!headers(portalPerformanceColumns('upfront')).includes('Sales value'));
    assert.ok(headers(portalPerformanceColumns('partner')).includes('Sales value'));
  });
  it('name the delivery price for who it is', () => {
    assert.ok(headers(portalDeliveryColumns('upfront')).includes('Price we paid'));
    assert.ok(headers(portalDeliveryColumns('partner')).includes('Shelf price'));
    assert.ok(!headers(portalDeliveryColumns('upfront')).includes('Shelf price'));
  });
  it('compare product prices and name the cheapest supplier', () => {
    const h = headers(PORTAL_PRODUCT_COLUMNS);
    assert.ok(h.includes('Your price') && h.includes('Lowest other price') && h.includes('Lowest price from'));
    const from = PORTAL_PRODUCT_COLUMNS.find((c) => c.header === 'Lowest price from')!;
    assert.equal(from.value({ comparison: { own: 4000, lowestOther: 3900, lowestSupplier: 'Obasanjo Farms', position: 'higher' } } as never), 'Obasanjo Farms');
    const compared = PORTAL_PRODUCT_COLUMNS.find((c) => c.header === 'Compared')!;
    assert.equal(compared.value({ comparison: { own: 4000, lowestOther: 3900, position: 'higher' } } as never), 'Higher');
    assert.equal(compared.value({ comparison: { own: 4000, lowestOther: null, position: 'none' } } as never), 'No other supplier');
  });
});
