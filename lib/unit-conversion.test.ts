import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_UNITS, toStockQuantity, unitsFor } from './unit-conversion';

test('converts recipe grams to a Kg stock unit and to a sized pack', () => {
  assert.equal(toStockQuantity({ name: 'Rice', unit_of_measure: 'Kg' }, 250, 'g', DEFAULT_UNITS), 0.25);
  assert.equal(toStockQuantity({ name: 'Rice', unit_of_measure: 'pack', size_qty: 25, size_unit: 'Kg' }, 500, 'g', DEFAULT_UNITS), 0.02);
});

test('offers the units an item can be measured in', () => {
  assert.deepEqual(unitsFor({ name: 'Rice', unit_of_measure: 'Kg' }, DEFAULT_UNITS), ['Kg', 'g']);
  assert.deepEqual(unitsFor({ name: 'Rice', unit_of_measure: 'pack', size_qty: 25, size_unit: 'Kg' }, DEFAULT_UNITS), ['pack', 'Kg', 'g']);
  assert.deepEqual(unitsFor({ name: 'Egg', unit_of_measure: 'pc' }, DEFAULT_UNITS), ['pc']);
});
