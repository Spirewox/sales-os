import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { creditsHref } from './credit-links';
import { mapCreditCustomerSummary, owedByOutlet } from './credit-mappers';

const owes = (id: string, outlets: [string, number, number][]) => mapCreditCustomerSummary({
  customer_id: id, customer_name: id, total_outstanding: outlets.reduce((s, [, owed]) => s + owed, 0),
  open_credit_count: outlets.length, overdue_count: 0, oldest_due_date: null,
  outlets: outlets.map(([hub_id, total_outstanding, overdue_count]) => ({ hub_id, total_outstanding, open_credit_count: 1, overdue_count })),
});

describe('owedByOutlet', () => {
  it("splits a customer's debt between the outlets the sales were recorded at", () => {
    const owed = owedByOutlet([owes('ezekiel', [['alade', 5000, 1], ['oniwaya', 9000, 0]]), owes('bola', [['alade', 2000, 0]])]);
    assert.deepEqual(owed.get('alade'), { amount: 7000, overdueCustomers: 1 });
    assert.deepEqual(owed.get('oniwaya'), { amount: 9000, overdueCustomers: 0 });
    assert.equal(owed.get('crownland'), undefined);
  });
});

describe('creditsHref', () => {
  it('keeps the location chosen on the page', () => {
    assert.equal(creditsHref({ overdue: '1' }, 'Alade Market'), '/credits?overdue=1&loc=Alade+Market');
    assert.equal(creditsHref({ customer: 'c1' }, null), '/credits?customer=c1');
    assert.equal(creditsHref({}, null), '/credits');
  });
});
