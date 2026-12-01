import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { effectiveCreditStatus, toKobo } from './credit-status';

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
