import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Sale } from '@/types';
import type { SaleCreditRecord } from '@/types/credits';
import { exportTable } from '../export';
import {
  CUSTOMER_CREDIT_COLUMNS, customerCreditRows, customerCreditTotals, customerSalesColumns, customerSalesRows, customerSalesTotals, customerSlug,
} from './customer-history';

const sale = (over: object) => ({
  id: 's1', date: '2026-11-25', hubName: 'Ikeja', agentName: 'Tolu Adebayo', status: 'Paid', isCredit: false, amount: 104000, discount: 4000,
  profitAmount: 21000, profitMargin: 20, item: { productName: 'Chicken wings', quantity: 2, saleUnit: 'Carton', unit: 'Kg', unitPrice: 54000 }, ...over,
}) as unknown as Sale;

const credit = (over: object) => ({
  id: 'c1', customerId: 'x', customerName: 'Ada', sale: { id: 's1', date: '2026-11-25', amount: 100000, paymentMode: 'Full Credit', productName: 'Titus' },
  originalAmount: 100000, amountOwed: 40000, dateIssued: '2026-11-25', dueDate: '2026-12-10', status: 'Pending', extensionCount: 0, dueDateExtensions: [],
  flagReason: 'internal only',
  payments: [
    { id: 'p2', date: '2026-12-03', amount: 20000, method: 'Cash', kind: 'payment', balanceAfter: 40000, note: 'internal only' },
    { id: 'p1', date: '2026-12-01', amount: 40000, method: 'Transfer', kind: 'payment', balanceAfter: 60000 },
  ],
  ...over,
}) as unknown as SaleCreditRecord;

describe('customer sales history', () => {
  it('writes a sale without profit or margin', () => {
    assert.deepEqual(exportTable(customerSalesColumns([]), [sale({})]), {
      headers: ['Date', 'Product', 'Quantity', 'Unit', 'Unit price', 'Discount', 'Amount', 'Payment', 'Outlet', 'Sold by'],
      cells: [['2026-11-25', 'Chicken wings', 2, 'Carton', 54000, 4000, 104000, 'Paid', 'Ikeja', 'Tolu Adebayo']],
    });
  });
  it('reads a credit sale from its credit record, since repaying never changes the sale', () => {
    const state = (credits: SaleCreditRecord[]) => exportTable(customerSalesColumns(credits), [sale({ isCredit: true, status: 'Pending' })]).cells[0][7];
    assert.equal(state([credit({ status: 'Clear', amountOwed: 0 })]), 'Credit, cleared');
    assert.equal(state([credit({ status: 'Overdue' })]), 'Credit, overdue');
    assert.equal(state([credit({})]), 'Credit, owing');
    assert.equal(state([]), 'On credit');
  });
  it('leaves out voided sales, newest first', () => {
    const rows = customerSalesRows([sale({ id: 'a', date: '2026-01-02' }), sale({ id: 'b', status: 'Voided' }), sale({ id: 'c', date: '2026-03-01' })]);
    assert.deepEqual(rows.map((s) => s.id), ['c', 'a']);
  });
  it('counts a sale of several products once in the total', () => {
    assert.equal(customerSalesTotals([sale({ amount: 1000 }), sale({ amount: 500.5 }), sale({ id: 's2', amount: 500 })]), 'Total ₦2,000.50 across 2 orders.');
  });
});

describe('customer credit history', () => {
  it('writes a part-repaid credit with its repayments in date order and nothing internal', () => {
    assert.deepEqual(exportTable(CUSTOMER_CREDIT_COLUMNS, [credit({})]), {
      headers: ['Date', 'Product', 'Credit given', 'Repaid', 'Balance', 'Due date', 'Status', 'Repayments'],
      cells: [['2026-11-25', 'Titus', 100000, 60000, 40000, '2026-12-10', 'Pending', '2026-12-01: ₦40,000 Transfer; 2026-12-03: ₦20,000 Cash']],
    });
  });
  it('does not count a write-off as repaid', () => {
    const c = credit({ amountOwed: 0, status: 'Clear', payments: [
      { id: 'p1', date: '2026-12-01', amount: 99999.5, method: 'Cash', kind: 'payment', balanceAfter: 0.5 },
      { id: 'p2', date: '2026-12-02', amount: 0.5, method: 'Write-off', kind: 'write_off', balanceAfter: 0 },
    ] });
    const row = exportTable(CUSTOMER_CREDIT_COLUMNS, [c]).cells[0];
    assert.equal(row[3], 99999.5);
    assert.match(String(row[7]), /₦0.50 written off$/);
    assert.equal(customerCreditTotals([c]), 'Credit given ₦100,000, repaid ₦99,999.50, written off ₦0.50, balance ₦0.');
  });
  it('keeps cleared credits and leaves out voided ones, newest first', () => {
    const rows = customerCreditRows([credit({ id: 'a', status: 'Clear', dateIssued: '2026-01-02' }), credit({ id: 'b', status: 'Voided' }), credit({ id: 'c' })]);
    assert.deepEqual(rows.map((c) => c.id), ['c', 'a']);
  });
});

describe('customerSlug', () => {
  it('makes a safe filename part', () => {
    assert.equal(customerSlug('Mama Put & Co. / Ìbàdàn'), 'mama-put-co-ibadan');
    assert.equal(customerSlug('///'), 'customer');
  });
});
