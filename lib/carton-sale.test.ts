import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cartonSaleErrors, defaultCartonUnit, soldByCarton, suggestedCartonKg } from './carton-sale';

const laps = { unitOfMeasure: 'Kg', baseSellingPrice: 4_800, cartonPrice: 46_000 };
const wings = { unitOfMeasure: 'Cartons', baseSellingPrice: 4_600, cartonPrice: 46_000, cartonWeight: 10 };

describe('selling by Carton or Kg', () => {
  it('is offered for products stocked in cartons, and in Kg with a carton price', () => {
    assert.deepEqual([wings, laps, { ...laps, cartonPrice: 0 }, { ...laps, cartonPrice: undefined }, { ...laps, unitOfMeasure: 'Units' }].map(soldByCarton), [true, true, false, false, false]);
    assert.equal(soldByCarton(undefined), false);
  });
  it('starts on the unit the product is stocked in', () => {
    assert.deepEqual([defaultCartonUnit(wings), defaultCartonUnit(laps)], ['Carton', 'Kg']);
  });
  it('suggests the weight only when the carton weight is known', () => {
    assert.equal(suggestedCartonKg(1.5, wings), 15);
    assert.equal(suggestedCartonKg(1.5, laps), 0);
    assert.equal(suggestedCartonKg(0, wings), 0);
  });
  it('needs no carton weight for a Kg product, but its weighed kg', () => {
    assert.deepEqual(cartonSaleErrors(laps, 'Carton', 1, 10.4), {});
    assert.deepEqual(cartonSaleErrors(laps, 'Kg', 2.3, 0), {});
    assert.deepEqual(cartonSaleErrors(laps, 'Carton', 1, 0), { saleWeightKg: 'Enter the weighed kg for Carton sales.' });
    assert.deepEqual(cartonSaleErrors(laps, 'Carton', 0.7, 7), { quantity: 'Carton quantity must be a multiple of 0.5.' });
    assert.deepEqual(cartonSaleErrors(laps, '', 1, 0), { saleUnit: 'Select Carton or Kg.' });
  });
  it('keeps the rules for a product stocked in cartons', () => {
    assert.deepEqual(cartonSaleErrors({ ...wings, cartonWeight: undefined }, 'Kg', 1, 0), { saleUnit: 'Set the SKU carton weight before recording a sale.' });
    assert.deepEqual(cartonSaleErrors({ ...wings, cartonPrice: 0 }, 'Carton', 1, 10), { saleUnit: 'Set a carton selling price on the SKU before selling by Carton.' });
    assert.deepEqual(cartonSaleErrors({ ...wings, baseSellingPrice: 0 }, 'Kg', 1, 0), { saleUnit: 'Set a selling price on the SKU before selling by Kg.' });
    assert.deepEqual(cartonSaleErrors(wings, 'Carton', 1, 9.8), {});
  });
});
