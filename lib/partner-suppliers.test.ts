import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  commissionError, effectiveCommission, partnerPayout, partnerCreditError, canChangeProductKind, statementMonth,
  buildStatement, lateAdjustments, owedToPartners, partnerStockAtShelf, partnerMarginPct, type StatementLine,
} from './partner-suppliers';

const line = (o: Partial<StatementLine>): StatementLine => ({
  kind: 'sale', date: '2026-11-03', productId: 'p1', productName: 'Smoked catfish', quantity: 2, unit: 'Kg',
  shelfPrice: 5000, salesValue: 10000, commissionPct: 15, commission: 1500, payout: 8500, ...o,
});

test('commission must be 15 to 100', () => {
  assert.equal(commissionError(undefined), 'Enter a commission rate.');
  assert.equal(commissionError(14.9), 'Commission must be at least 15%.');
  assert.equal(commissionError(101), 'Commission cannot be more than 100%.');
  assert.equal(commissionError(15), null);
  assert.equal(commissionError(22.5), null);
});

test('a product rate overrides the partner rate', () => {
  assert.equal(effectiveCommission({}, { commissionPct: 15 }), 15);
  assert.equal(effectiveCommission({ commissionPct: 25 }, { commissionPct: 15 }), 25);
});

test('payout is list price times quantity less commission, to 2 places', () => {
  assert.equal(partnerPayout({ listUnitPrice: 5000, quantity: 2, commissionPct: 15 }), 8500);
  assert.equal(partnerPayout({ listUnitPrice: 1333.33, quantity: 3, commissionPct: 17.5 }), 3299.99);
});

test('credit is refused for a partner product without consent, naming both', () => {
  const lines = [{ productName: 'Smoked catfish', partnerName: 'Ade Farms', isPartner: true, allowCredit: false }];
  const msg = 'Ade Farms has not agreed to credit sales for Smoked catfish. Take full payment or remove it.';
  assert.equal(partnerCreditError(lines, 'Full Credit'), msg);
  assert.equal(partnerCreditError(lines, 'Partial Credit'), msg);
  assert.equal(partnerCreditError(lines, 'Full Payment'), null);
  assert.equal(partnerCreditError([{ ...lines[0], allowCredit: true }], 'Full Credit'), null);
  assert.equal(partnerCreditError([{ productName: 'Hake', isPartner: false }], 'Full Credit'), null);
});

test('kind changes only with no stock at any location', () => {
  assert.equal(canChangeProductKind([{ currentStock: 0 }, { currentStock: 0 }]), true);
  assert.equal(canChangeProductKind([{ currentStock: 0 }, { currentStock: 3 }]), false);
});

test('statement month is the Lagos month', () => {
  assert.equal(statementMonth('2026-11-30T23:30:00.000Z'), '2026-12');
  assert.equal(statementMonth('2026-11-30T10:00:00.000Z'), '2026-11');
});

test('statement status follows the month and payments', () => {
  const lines = [line({}), line({ kind: 'loss', payout: 4250, salesValue: 5000, commission: 750, quantity: 1 })];
  const open = buildStatement({ month: '2026-12', lines, payments: [], today: '2026-12-03' });
  assert.equal(open.status, 'Open');
  assert.equal(open.owed, 12750);
  const due = buildStatement({ month: '2026-11', lines, payments: [], today: '2026-12-03' });
  assert.equal(due.status, 'Due');
  const part = buildStatement({ month: '2026-11', lines, payments: [{ id: 'x', amount: 5000, paidOn: '2026-12-02', reference: 'TRF1' }], today: '2026-12-03' });
  assert.deepEqual([part.status, part.paid, part.balance], ['Part paid', 5000, 7750]);
  const paid = buildStatement({ month: '2026-11', lines, payments: [{ id: 'x', amount: 12750, paidOn: '2026-12-02', reference: 'TRF1' }], today: '2026-12-03' });
  assert.equal(paid.status, 'Paid');
  assert.equal(paid.units, 3);
});

test('a change to a Paid month becomes an adjustment on the next open month', () => {
  const voided = line({ payout: -8500, salesValue: -10000, commission: -1500, quantity: -2, date: '2026-10-12' });
  const out = lateAdjustments({ paidMonths: new Set(['2026-10']), changes: [{ month: '2026-10', line: voided }, { month: '2026-11', line: line({}) }], nextOpenMonth: '2026-12' });
  assert.equal(out.length, 1);
  assert.equal(out[0].kind, 'adjustment');
  assert.equal(out[0].payout, -8500);
  assert.ok(out[0].date.startsWith('2026-12'));
});

test('owed to partners sums unpaid balances of Due and Part paid', () => {
  assert.equal(owedToPartners([{ status: 'Due', balance: 100 }, { status: 'Part paid', balance: 50 }, { status: 'Open', balance: 999 }, { status: 'Paid', balance: 0 }]), 150);
});

test('partner stock is valued at shelf price, carton products by the carton', () => {
  assert.equal(partnerStockAtShelf([
    { currentStock: 4, partnerSupplierId: 's', unitOfMeasure: 'Kg', baseSellingPrice: 5000 },
    { currentStock: 2, partnerSupplierId: 's', unitOfMeasure: 'Cartons', baseSellingPrice: 900, cartonPrice: 20000 },
    { currentStock: -1, partnerSupplierId: 's', unitOfMeasure: 'Kg', baseSellingPrice: 5000 },
    { currentStock: 9, unitOfMeasure: 'Kg', baseSellingPrice: 5000 },
  ]), 60000);
});

test('partner margin is the commission, owned products return null', () => {
  assert.equal(partnerMarginPct({ partnerSupplierId: 's' }, 15), 15);
  assert.equal(partnerMarginPct({ partnerSupplierId: 's', commissionPct: 20 }, 15), 20);
  assert.equal(partnerMarginPct({}, 15), null);
});

test('supplier body sends commission only for partners', async () => {
  const { partnerSupplierBody } = await import('./partner-suppliers');
  assert.deepEqual(partnerSupplierBody('upfront'), { terms: 'upfront' });
  // Commission is set per product, so a partner supplier carries none.
  assert.deepEqual(partnerSupplierBody('partner'), { terms: 'partner' });
});

test('supplier terms label', async () => {
  const { supplierTermsLabel } = await import('./partner-suppliers');
  assert.equal(supplierTermsLabel({ terms: 'partner' }), 'Partner');
  assert.equal(supplierTermsLabel({ terms: 'upfront' }), 'Pay up front');
  assert.equal(supplierTermsLabel({}), 'Pay up front');
});

test('movement labels name partner stock moves', async () => {
  const { movementLabel } = await import('./partner-suppliers');
  assert.equal(movementLabel('CONSIGNMENT_IN'), 'Received from partner');
  assert.equal(movementLabel('CONSIGNMENT_RETURN'), 'Returned to partner');
  assert.equal(movementLabel('PURCHASE'), 'PURCHASE');
});

test('product margin: commission for partner products, price less cost for owned', async () => {
  const { productMarginPct } = await import('./partner-suppliers');
  assert.equal(productMarginPct({ partnerSupplierId: 's', avgUnitCost: 0, baseSellingPrice: 5000, partnerCommissionPct: 15 }), 15);
  assert.equal(productMarginPct({ partnerSupplierId: 's', avgUnitCost: 0, baseSellingPrice: 5000, commissionPct: 22, partnerCommissionPct: 15 }), 22);
  assert.equal(productMarginPct({ avgUnitCost: 4000, baseSellingPrice: 5000 }), 20);
  assert.equal(productMarginPct({ avgUnitCost: 30000, unitOfMeasure: 'Cartons', baseSellingPrice: 2000, cartonPrice: 40000 }), 25);
  assert.equal(productMarginPct({ avgUnitCost: 10, baseSellingPrice: 0 }), 0);
});

test('every partner product needs its own commission of 15% or more', async () => {
  const { productCommissionError } = await import('./partner-suppliers');
  assert.equal(productCommissionError(undefined), 'Enter a commission rate.');
  assert.equal(productCommissionError(10), 'Commission must be at least 15%.');
  assert.equal(productCommissionError(30), null);
});

test('partner product body', async () => {
  const { partnerProductBody } = await import('./partner-suppliers');
  assert.deepEqual(partnerProductBody('sup_7', { commissionPct: 20, allowCredit: true, compareWithSku: 'FIS-102' }), {
    partner_supplier_id: 'sup_7', commission_pct: 20, allow_credit: true, compare_with_sku: 'FIS-102', avg_unit_cost: 0,
  });
  assert.deepEqual(partnerProductBody(undefined, { allowCredit: true }), {});
});

test('receiving partner stock: no cost, shelf price, partner named', async () => {
  const { partnerStockMove } = await import('./partner-suppliers');
  const item = { id: 'p1', name: 'Smoked catfish', currentStock: 5, unitOfMeasure: 'Kg', baseSellingPrice: 7500, partnerSupplierId: 'sup_7', partnerSupplierName: 'Ade Farms' };
  assert.deepEqual(partnerStockMove('receive', item, { quantity: 10, expiryDate: '2027-01-10', date: '2026-12-03' }), {
    payload: { item_id: 'p1', type: 'CONSIGNMENT_IN', quantity: 10, unit_cost: 0, unit_price: 7500, supplier: 'Ade Farms', supplier_id: 'sup_7', expiry_date: '2027-01-10', movement_date: '2026-12-03', notes: undefined },
  });
  assert.deepEqual(partnerStockMove('receive', item, { quantity: 0 }), { error: 'Quantity must be more than 0.' });
});

test('returning partner stock needs a reason and enough on hand', async () => {
  const { partnerStockMove } = await import('./partner-suppliers');
  const item = { id: 'p1', name: 'Smoked catfish', currentStock: 5, unitOfMeasure: 'Kg', baseSellingPrice: 7500, partnerSupplierId: 'sup_7', partnerSupplierName: 'Ade Farms' };
  assert.deepEqual(partnerStockMove('return', item, { quantity: 2 }), { error: 'Choose why it is going back.' });
  assert.deepEqual(partnerStockMove('return', item, { quantity: 6, reason: 'Expired' }), { error: 'Only 5 Kg on hand to return.' });
  const ok = partnerStockMove('return', item, { quantity: 2, reason: 'Expired', notes: 'Batch PB12' });
  assert.equal('payload' in ok && ok.payload.type, 'CONSIGNMENT_RETURN');
  assert.equal('payload' in ok && ok.payload.quantity, -2);
  assert.equal('payload' in ok && ok.payload.reason, 'Expired');
});

test('stock value counts owned stock at cost; partner stock is shown apart at shelf price', async () => {
  const { stockValueSplit } = await import('./partner-suppliers');
  const out = stockValueSplit([
    { currentStock: 10, avgUnitCost: 400, baseSellingPrice: 500, unitOfMeasure: 'Kg' },
    { currentStock: 4, avgUnitCost: 0, baseSellingPrice: 7500, unitOfMeasure: 'Kg', partnerSupplierId: 's' },
    { currentStock: -2, avgUnitCost: 400, baseSellingPrice: 500, unitOfMeasure: 'Kg' },
  ]);
  assert.deepEqual(out, { cost: 4000, retail: 5000, partnerShelf: 30000 });
});

test('#5 supplier body leaves terms out for someone who may not set them', async () => {
  const { partnerSupplierBody } = await import('./partner-suppliers');
  assert.deepEqual(partnerSupplierBody('partner', false), {});
});

test('#8 list price follows the unit actually sold', async () => {
  const { listUnitPriceForSaleUnit } = await import('./partner-suppliers');
  const carton = { unitOfMeasure: 'Cartons', baseSellingPrice: 4500, cartonPrice: 85000 };
  assert.equal(listUnitPriceForSaleUnit(carton, 'Carton'), 85000);
  assert.equal(listUnitPriceForSaleUnit(carton, 'Kg'), 4500);
  assert.equal(listUnitPriceForSaleUnit(carton, undefined), 85000);
  const kg = { unitOfMeasure: 'Kg', baseSellingPrice: 7500, cartonPrice: 140000 };
  assert.equal(listUnitPriceForSaleUnit(kg, 'Carton'), 140000);
  assert.equal(listUnitPriceForSaleUnit(kg, 'Kg'), 7500);
  assert.equal(listUnitPriceForSaleUnit({ unitOfMeasure: 'Units', baseSellingPrice: 500 }, undefined), 500);
});

test('#7 statement quantities keep decimals and are summed per unit', async () => {
  const { unitsByUnit } = await import('./partner-suppliers');
  const l = (quantity: number, unit: string) => ({ quantity, unit }) as never;
  assert.equal(unitsByUnit([l(2.5, 'Kg'), l(1.25, 'Kg'), l(3, 'Cartons'), l(0, '')]), '3.75 Kg, 3 Cartons');
});

test('#6 a bulk stock update follows the partner stock rules', async () => {
  const { batchMoveError } = await import('./partner-suppliers');
  const cat = { name: 'Smoked Catfish', partnerSupplierId: 's' };
  const hake = { name: 'Hake Fish' };
  assert.equal(batchMoveError('PURCHASE', [{ item: hake, quantity: 2 }, { item: cat, quantity: 3 }]), 'Smoked Catfish is a partner product. Receive it from the partner instead.');
  assert.equal(batchMoveError('CONSIGNMENT_IN', [{ item: hake, quantity: 2 }]), 'Hake Fish is not a partner product.');
  assert.match(batchMoveError('ADJUSTMENT', [{ item: cat, quantity: -1 }]) ?? '', /^Give a reason/);
  assert.equal(batchMoveError('ADJUSTMENT', [{ item: cat, quantity: -1 }], 'Damaged'), null);
  assert.equal(batchMoveError('PURCHASE', [{ item: hake, quantity: 2 }]), null);
  assert.equal(batchMoveError('TRANSFER', [{ item: cat, quantity: 2 }]), null);
});
