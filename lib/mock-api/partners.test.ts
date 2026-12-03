import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ApiProduct, ApiSale, ApiStockLog, ApiSupplier } from '@/types/api';
import { checkProductCommission, checkSale, checkStockMove, partnerStatements, recordStatementPayment, saveSupplier, type PartnerDb } from './partners';

let n = 0;
const id = () => `t_${(n += 1)}`;
const TODAY = '2026-12-03';

function fixture(): PartnerDb {
  const suppliers = [
    { _id: 'ade', name: 'Ade Farms', terms: 'partner', commission_pct: 15 },
    { _id: 'atl', name: 'Atlantic', terms: 'upfront' },
  ] as ApiSupplier[];
  const products = [
    { _id: 'cat', name: 'Smoked catfish', unit_of_measure: 'Kg', base_selling_price: 5000, avg_unit_cost: 0, partner_supplier_id: 'ade', allow_credit: false },
    { _id: 'bale', name: 'Stockfish bale', unit_of_measure: 'Cartons', base_selling_price: 80000, carton_price: 80000, avg_unit_cost: 0, partner_supplier_id: 'ade', allow_credit: true },
    { _id: 'hake', name: 'Hake Fish', unit_of_measure: 'Cartons', base_selling_price: 48000, avg_unit_cost: 41000 },
  ] as ApiProduct[];
  const sale = (sid: string, date: string, qty: number, extra: Partial<ApiSale> = {}): ApiSale => ({
    _id: sid, customer: 'c1', customer_name: 'Bisi', amount: qty * 5000, date, status: 'Paid', hub_name: 'Lagos Hub',
    item: { product_id: 'cat', product_name: 'Smoked catfish', quantity: qty, unit: 'Kg', unit_price: 5000, unit_cost: 4250, partner_supplier_id: 'ade', commission_pct: 15, partner_payout: qty * 4250 },
    ...extra,
  } as ApiSale);
  const sales = [
    sale('s1', '2026-12-02T10:00:00Z', 2),
    sale('s2', '2026-11-10T10:00:00Z', 4),
    sale('s3', '2026-11-12T10:00:00Z', 1, { status: 'Voided', updatedAt: '2026-12-02T09:00:00Z' }),
    sale('s4', '2026-10-05T10:00:00Z', 2),
  ];
  const stockLogs = [
    { _id: 'l1', item: { _id: 'cat' }, item_name: 'Smoked catfish', type: 'ADJUSTMENT', quantity: -1, uom: 'Kg', unit_cost: 0, unit_price: 5000, reason: 'Damaged', date: '2026-10-20T10:00:00Z', agent: 'u1' },
  ] as ApiStockLog[];
  return {
    suppliers, products, sales, stockLogs,
    statementPayments: { ade: { '2026-11': [{ id: 'p1', amount: 21250, paidOn: '2026-12-01', reference: 'TRF-11' }] } },
  };
}

describe('saveSupplier', () => {
  it('saves a partner without a rate: commission is set per product', () => {
    const list: ApiSupplier[] = [];
    const res = saveSupplier(list, null, { name: 'X', terms: 'partner', commission_pct: 10 }, id);
    assert.equal(res.status, 200);
    assert.deepEqual([list[0].terms, list[0].commission_pct], ['partner', undefined]);
  });
  it('keeps terms and drops commission for pay up front', () => {
    const list: ApiSupplier[] = [];
    const res = saveSupplier(list, null, { name: 'Y', terms: 'upfront', commission_pct: 30 }, id);
    assert.equal(res.status, 200);
    assert.equal(list[0].terms, 'upfront');
    assert.equal(list[0].commission_pct, undefined);
  });
  it('switches an existing supplier to partner', () => {
    const list = [{ _id: 'a', name: 'A', terms: 'upfront' }] as ApiSupplier[];
    assert.equal(saveSupplier(list, 'a', { terms: 'partner' }, id).status, 200);
    assert.equal(list[0].terms, 'partner');
  });
});

describe('checkProductCommission', () => {
  it('needs a commission of 15% or more on every partner product', () => {
    assert.equal(checkProductCommission({ partner_supplier_id: 'ade' }), 'Enter a commission rate.');
    assert.equal(checkProductCommission({ partner_supplier_id: 'ade', commission_pct: 12 }), 'Commission must be at least 15%.');
    assert.equal(checkProductCommission({ partner_supplier_id: 'ade', commission_pct: 20 }), null);
    assert.equal(checkProductCommission({ name: 'Hake' }), null);
  });
});

describe('sample partner products', () => {
  it('each carry their own commission', async () => {
    const db = await import('./data');
    const partnerProducts = db.products.filter((p) => p.partner_supplier_id);
    assert.ok(partnerProducts.length > 0);
    for (const p of partnerProducts) assert.ok((p.commission_pct ?? 0) >= 15, p.name);
    assert.ok(db.suppliers.filter((s) => s.terms === 'partner').every((s) => s.commission_pct === undefined));
  });
});

describe('checkStockMove', () => {
  const { products } = fixture();
  it('refuses a purchase of a partner product', () => {
    assert.equal(checkStockMove(products, { item_id: 'cat', type: 'PURCHASE', quantity: 5 }), 'Smoked catfish is a partner product. Receive it from the partner instead.');
  });
  it('refuses receiving an owned product from a partner', () => {
    assert.equal(checkStockMove(products, { item_id: 'hake', type: 'CONSIGNMENT_IN', quantity: 5 }), 'Hake Fish is not a partner product.');
  });
  it('needs a reason to reduce partner stock', () => {
    assert.match(checkStockMove(products, { item_id: 'cat', type: 'ADJUSTMENT', quantity: -2 }) ?? '', /^Give a reason/);
    assert.equal(checkStockMove(products, { item_id: 'cat', type: 'ADJUSTMENT', quantity: -2, reason: 'Theft' }), null);
    assert.equal(checkStockMove(products, { item_id: 'cat', type: 'ADJUSTMENT', quantity: 3 }), null);
  });
});

describe('checkSale', () => {
  const { products, suppliers } = fixture();
  it('refuses credit without consent and allows it with consent', () => {
    assert.equal(checkSale(products, suppliers, { payment_mode: 'Full Credit', item: { product_id: 'cat' } }), 'Ade Farms has not agreed to credit sales for Smoked catfish. Take full payment or remove it.');
    assert.equal(checkSale(products, suppliers, { payment_mode: 'Partial Credit', item: { product_id: 'bale' } }), null);
    assert.equal(checkSale(products, suppliers, { payment_mode: 'Full Payment', item: { product_id: 'cat' } }), null);
  });
});

describe('partnerStatements', () => {
  it('builds Open, Paid and Due months, newest first, with losses', () => {
    const st = partnerStatements(fixture(), 'ade', TODAY);
    assert.deepEqual(st.map((s) => [s.month, s.status]), [['2026-12', 'Open'], ['2026-11', 'Paid'], ['2026-10', 'Due']]);
    const oct = st[2];
    assert.equal(oct.owed, 2 * 4250 + 4250);
    assert.ok(oct.lines.some((l) => l.kind === 'loss' && l.note === 'Damaged'));
  });
  it('keeps a sale voided after payment on the paid month and reverses it in the open month', () => {
    const st = partnerStatements(fixture(), 'ade', TODAY);
    const nov = st.find((s) => s.month === '2026-11')!;
    assert.equal(nov.owed, 5 * 4250);
    const dec = st.find((s) => s.month === '2026-12')!;
    const adj = dec.lines.find((l) => l.kind === 'adjustment')!;
    assert.equal(adj.payout, -4250);
    assert.equal(dec.owed, 2 * 4250 - 4250);
  });
  it('returns nothing for a pay up front supplier', () => {
    assert.deepEqual(partnerStatements(fixture(), 'atl', TODAY), []);
  });
});

describe('recordStatementPayment', () => {
  it('records a part payment, then refuses overpaying', () => {
    const db = fixture();
    const part = recordStatementPayment(db, 'ade', '2026-10', { amount: 5000, reference: 'TRF-10' }, 'Funmi', TODAY, id);
    assert.equal(part.status, 200);
    assert.equal((part.data as { status: string }).status, 'Part paid');
    const over = recordStatementPayment(db, 'ade', '2026-10', { amount: 99999, reference: 'TRF-10b' }, 'Funmi', TODAY, id);
    assert.equal(over.status, 400);
    assert.match((over.data as { message: string }).message, /^Payment is more than/);
  });
  it('refuses the open month, a missing reference and an unknown month', () => {
    const db = fixture();
    assert.equal(recordStatementPayment(db, 'ade', '2026-12', { amount: 10, reference: 'x' }, 'F', TODAY, id).status, 400);
    assert.equal(recordStatementPayment(db, 'ade', '2026-10', { amount: 10 }, 'F', TODAY, id).status, 400);
    assert.equal(recordStatementPayment(db, 'ade', '2025-01', { amount: 10, reference: 'x' }, 'F', TODAY, id).status, 404);
  });
});

describe('sample partner data', () => {
  it('gives Ade Farms an open month, a paid last month with a reversal, and a part paid month before', async () => {
    const db = await import('./data');
    const { statementMonth } = await import('../partner-suppliers');
    const today = new Date().toISOString().slice(0, 10);
    const st = partnerStatements(db, 'sup_7', today);
    assert.equal(st[0].status, 'Open');
    assert.equal(st[0].month, statementMonth(new Date()));
    assert.equal(st[1].status, 'Paid');
    assert.equal(st[2].status, 'Part paid');
    assert.ok(st[0].lines.some((l) => l.kind === 'adjustment'));
    const mt = partnerStatements(db, 'sup_8', today);
    assert.equal(mt[1].status, 'Due');
    assert.equal(mt[2].status, 'Paid');
  });
  it('records the cost of a partner sale as the payout', async () => {
    const db = await import('./data');
    const s = db.sales.find((x) => x.item?.partner_supplier_id)!;
    assert.equal(Math.round(s.item!.unit_cost! * s.item!.quantity), Math.round(s.item!.partner_payout!));
    assert.equal(db.suppliers.filter((x) => x.terms === 'partner').length, 2);
  });
});

describe('statement fixes from review', () => {
  const voidedIn = (db: PartnerDb, at: string) => {
    const s = db.sales.find((x) => x._id === 's3')!;
    (s as ApiSale & { voided_at?: string }).voided_at = at;
    s.updatedAt = '2027-03-01T00:00:00Z'; // a later touch must not move the reversal
    return db;
  };

  it('#1 keeps a late-void reversal on the month it was voided in, whatever today is', () => {
    for (const today of ['2026-12-20', '2027-01-05', '2027-02-03']) {
      const st = partnerStatements(voidedIn(fixture(), '2026-12-02T09:00:00Z'), 'ade', today);
      const dec = st.find((s) => s.month === '2026-12')!;
      assert.equal(dec.lines.filter((l) => l.kind === 'adjustment').reduce((n, l) => n + l.payout, 0), -4250, today);
      assert.ok(st.filter((s) => s.month !== '2026-12').every((s) => !s.lines.some((l) => l.kind === 'adjustment' && l.payout === -4250)), today);
    }
  });

  it('#2 drops a sale voided while its month was only part paid, with no adjustment', () => {
    const db = voidedIn(fixture(), '2026-12-02T09:00:00Z');
    db.statementPayments.ade['2026-11'] = [{ id: 'p1', amount: 5000, paidOn: '2026-12-01', reference: 'TRF-11' }];
    const st = partnerStatements(db, 'ade', TODAY);
    const nov = st.find((s) => s.month === '2026-11')!;
    assert.equal(nov.owed, 4 * 4250);
    assert.equal(nov.status, 'Part paid');
    assert.ok(st.every((s) => !s.lines.some((l) => l.kind === 'adjustment')));
  });

  it('#3 carries a negative month to the next one instead of calling it paid', () => {
    const db = voidedIn(fixture(), '2027-01-10T09:00:00Z');
    const st = partnerStatements(db, 'ade', '2027-02-03');
    const jan = st.find((s) => s.month === '2027-01')!;
    assert.equal(jan.owed, 0);
    const feb = st.find((s) => s.month === '2027-02')!;
    const carry = feb.lines.find((l) => l.note?.startsWith('Carried from'));
    assert.equal(carry?.payout, -4250);
  });

  it('#4 still shows statements for a partner switched to pay up front', () => {
    const db = fixture();
    db.suppliers[0].terms = 'upfront';
    const st = partnerStatements(db, 'ade', TODAY);
    assert.equal(st.find((s) => s.month === '2026-10')?.status, 'Due');
  });
});
