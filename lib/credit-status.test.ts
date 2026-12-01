import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canWriteOffBalance, effectiveCreditStatus, formatNairaExact, toKobo } from './credit-status';

describe('effectiveCreditStatus', () => {
  it('treats a fully paid credit as cleared even when the stored status is Overdue', () => {
    assert.equal(toKobo(1.3713474800169934e-12), 0);
    assert.equal(effectiveCreditStatus('Overdue', 1.3713474800169934e-12), 'Clear');
    assert.equal(effectiveCreditStatus('Pending', 0), 'Clear');
  });

  it('keeps a real balance open', () => {
    assert.equal(effectiveCreditStatus('Overdue', 0.1), 'Overdue');
    assert.equal(toKobo(0.09999999999854481), 0.1);
  });

  it('leaves voided credits voided', () => {
    assert.equal(effectiveCreditStatus('Voided', 0), 'Voided');
  });
});

describe('toKobo', () => {
  it('rounds half away from zero without float drift', () => {
    assert.equal(toKobo(1.005), 1.01);
    assert.equal(toKobo(21950.346), 21950.35);
    assert.equal(toKobo(-1.005), -1.01);
    assert.equal(Object.is(toKobo(-0.001), 0), true);
  });
});

describe('canWriteOffBalance', () => {
  it('allows open credits owing under ₦1', () => {
    assert.equal(canWriteOffBalance('Overdue', 0.1), true);
    assert.equal(canWriteOffBalance('Pending', 0.99), true);
    assert.equal(canWriteOffBalance('Overdue', 0.999), false); // rounds to ₦1.00
  });

  it('refuses ₦1 or more, and closed credits', () => {
    assert.equal(canWriteOffBalance('Overdue', 1), false);
    assert.equal(canWriteOffBalance('Overdue', 50.35), false);
    assert.equal(canWriteOffBalance('Clear', 0.1), false);
    assert.equal(canWriteOffBalance('Voided', 0), false);
  });
});

describe('formatNairaExact', () => {
  it('keeps kobo only when there are any', () => {
    assert.equal(formatNairaExact(0.1), '₦0.10');
    assert.equal(formatNairaExact(0.09999999999854481), '₦0.10');
    assert.equal(formatNairaExact(1050), '₦1,050');
    assert.equal(formatNairaExact(50.346), '₦50.35');
    assert.equal(formatNairaExact(-2.5), '-₦2.50');
  });
});
