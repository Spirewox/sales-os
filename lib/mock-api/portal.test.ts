import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as data from './data';
import { findForbiddenKeys, upfrontSafe } from '../portal';
import {
  acceptInvite, invitePortalUser, portalDeliveries, portalIssues, portalLogin, portalMe, portalOverview, portalPerformance,
  portalProducts, portalStatement, portalStatements, removePortalUser, type PortalDb,
} from './portal';
import { portalProfile } from './supplier-profiles';

const all = { inRange: () => true };
const NOW = new Date();
/** A fresh copy of the sample data, so tests that change users don't affect each other. */
const db = (): PortalDb => ({
  ...data,
  suppliers: data.suppliers.map((s) => ({ ...s })),
  portalUsers: data.portalUsers.map((u) => ({ ...u })),
});

const everything = (d: PortalDb, sup: string) => ({
  overview: portalOverview(d, sup, all),
  deliveries: portalDeliveries(d, sup, all),
  products: portalProducts(d, sup),
  performance: portalPerformance(d, sup, all),
  issues: portalIssues(d, sup),
  statements: portalStatements(d, sup, NOW),
  statement: portalStatements(d, sup, NOW)?.[1] ? portalStatement(d, sup, portalStatements(d, sup, NOW)![1].month, NOW) : null,
  profile: portalProfile(d, sup),
});

describe('supplier portal responses', () => {
  for (const sup of ['sup_7', 'sup_1']) {
    it(`never leak a forbidden field or another supplier (${sup})`, () => {
      const d = db();
      const out = everything(d, sup);
      assert.deepEqual(findForbiddenKeys(out), []);
      // Other suppliers' ids never appear; their names only as the source of the lowest price.
      const json = JSON.stringify(out);
      const withoutLowest = JSON.stringify(out, (k, v) => (k === 'lowestSupplier' ? undefined : v));
      for (const other of d.suppliers.filter((s) => s._id !== sup)) {
        assert.ok(!json.includes(`"${other._id}"`), `${sup} shows ${other._id}`);
        assert.ok(!withoutLowest.includes(other.name), `${sup} shows ${other.name}`);
      }
    });
  }

  it('show a pay up front supplier no sales money', () => {
    const d = db();
    assert.deepEqual(upfrontSafe({ o: portalOverview(d, 'sup_1', all), p: portalProducts(d, 'sup_1'), f: portalPerformance(d, 'sup_1', all) }), []);
  });

  it('show a partner sales value and earnings', () => {
    const o = portalOverview(db(), 'sup_7', all);
    assert.ok((o.salesValue ?? 0) > 0 && (o.earned ?? 0) > 0 && o.earned! < o.salesValue!);
  });

  it('split a product shared with another supplier and mark it estimated', () => {
    const d = db();
    const hake = portalProducts(d, 'sup_1').find((p) => p.name === 'Hake Fish')!;
    assert.equal(hake.estimated, true);
    const record = d.products.find((p) => p.name === 'Hake Fish')!;
    assert.ok(hake.stockLeft < record.current_stock);
  });

  it('name the supplier with the lowest price, as text only', () => {
    const hake = portalProducts(db(), 'sup_1').find((p) => p.name === 'Hake Fish')!;
    assert.equal(hake.comparison.lowestOther, 40200);
    assert.equal(hake.comparison.lowestSupplier, 'Obasanjo Farms');
    const bale = portalProducts(db(), 'sup_7').find((p) => p.sku.startsWith('FIS-P'))!;
    if (bale.comparison.lowestOther != null) assert.ok(bale.comparison.lowestSupplier);
    const alone = portalProducts(db(), 'sup_7').find((p) => p.comparison.position === 'none');
    if (alone) assert.equal(alone.comparison.lowestSupplier, undefined);
  });

  it('show only the note written for the supplier', () => {
    const issues = portalIssues(db(), 'sup_1');
    const issue = issues.find((i) => i.id === 'issue_1')!;
    assert.equal(issue.note, data.supplierIssues.find((i) => i._id === 'issue_1')!.supplier_note);
    assert.equal('description' in issue, false);
  });

  it('give pay up front suppliers no statements', () => {
    assert.equal(portalStatements(db(), 'sup_1', NOW), null);
  });
});

describe('portal access', () => {
  it('signs a removed person or an inactive supplier out', () => {
    const d = db();
    const user = d.portalUsers.find((u) => u.supplier_id === 'sup_7' && u.status === 'active')!;
    assert.equal(portalMe(d, user._id).status, 200);
    removePortalUser(d, user._id);
    assert.equal(portalMe(d, user._id).status, 401);
    const d2 = db();
    const u2 = d2.portalUsers.find((u) => u.supplier_id === 'sup_1' && u.status === 'active')!;
    d2.suppliers.find((s) => s._id === 'sup_1')!.is_active = false;
    assert.equal(portalMe(d2, u2._id).status, 401);
    assert.equal(portalLogin(d2, u2.email).status, 401);
  });

  it('refuses an expired invite link', () => {
    const d = db();
    const expired = d.portalUsers.find((u) => u.status === 'invited')!;
    const res = acceptInvite(d, `inv_${expired._id}`, 'longenough', NOW);
    assert.equal(res.status, 400);
    assert.deepEqual(res.data, { message: 'This link has expired. Ask Fudfarmer to send a new one.' });
  });

  it('refuses to invite someone who already has access, and gives a link otherwise', () => {
    const d = db();
    const active = d.portalUsers.find((u) => u.supplier_id === 'sup_7' && u.status === 'active')!;
    assert.deepEqual(invitePortalUser(d, 'sup_7', { name: 'Ade', email: active.email.toUpperCase() }, NOW).data, { message: 'This person already has access.' });
    const ok = invitePortalUser(d, 'sup_7', { name: 'Bola Ade', email: 'bola@adefarms.ng' }, NOW);
    assert.equal(ok.status, 200);
    assert.match((ok.data as { invite_link: string }).invite_link, /^\/portal\/accept-invite\?token=inv_/);
    const token = (ok.data as { invite_link: string }).invite_link.split('token=')[1];
    assert.equal(acceptInvite(d, token, 'short', NOW).status, 400);
    assert.equal(acceptInvite(d, token, 'longenough', NOW).status, 200);
    assert.deepEqual(acceptInvite(d, token, 'longenough', NOW).data, { message: 'This link has already been used.' });
  });
});

describe('review fixes', () => {
  /** One SKU at two locations: sup_1 buys into Lagos, sup_2 into Ife, cheaper. */
  const twoLocations = (): PortalDb => {
    const d = db();
    const base = { sku: 'RICE50', name: 'Rice 50kg', category: 'Grain', unit_of_measure: 'Units', min_stock_level: 5, avg_unit_cost: 70000, base_selling_price: 80000, is_active: true, last_stock_update: '2026-11-01' };
    d.products = [...d.products,
      { ...base, _id: 'rice_lagos', current_stock: 10, hub: { _id: 'hub_lagos', hub_name: 'Lagos Hub' } },
      { ...base, _id: 'rice_ife', current_stock: 90, hub: { _id: 'hub_ife', hub_name: 'Ife Hub' } },
    ] as never;
    const log = (id: string, item: string, sup: string, qty: number, cost: number, date: string) => ({ _id: id, item: { _id: item }, item_name: 'Rice 50kg', type: 'Purchase', quantity: qty, uom: 'Units', unit_cost: cost, unit_price: 80000, supplier_id: sup, agent: 'u', date });
    d.stockLogs = [...d.stockLogs, log('r1', 'rice_lagos', 'sup_1', 20, 70000, '2026-11-02T10:00:00Z'), log('r2', 'rice_ife', 'sup_2', 200, 65000, '2026-11-03T10:00:00Z')] as never;
    const sale = (id: string, item: string, qty: number) => ({ _id: id, customer: 'c', customer_name: 'X', amount: qty * 80000, date: '2026-11-20T10:00:00Z', status: 'Paid', item: { product_id: item, product_name: 'Rice 50kg', quantity: qty, unit: 'Units', unit_price: 80000 } });
    d.sales = [...d.sales, sale('rs1', 'rice_lagos', 10), sale('rs2', 'rice_ife', 110)] as never;
    return d;
  };

  it('I1 gives one row per SKU, split by share of deliveries across every location, and compares with the cheaper supplier', () => {
    const rows = portalProducts(twoLocations(), 'sup_1').filter((p) => p.sku === 'RICE50');
    assert.equal(rows.length, 1);
    const rice = rows[0];
    assert.equal(rice.estimated, true);
    // sup_1 delivered 20 of 220 units: its share of 100 in stock and 120 sold.
    assert.equal(rice.stockLeft, Math.round(100 * (20 / 220) * 100) / 100);
    assert.equal(rice.unitsSold, Math.round(120 * (20 / 220) * 100) / 100);
    assert.deepEqual(rice.comparison, { own: 70000, lowestOther: 65000, lowestSupplier: 'Obasanjo Farms', position: 'higher' });
    assert.equal(rice.stockByLocation.length, 2);
  });

  it('M14 never leaks for any supplier or any statement', () => {
    const d = twoLocations();
    for (const s of d.suppliers) {
      const out = { ...everything(d, s._id), all: (portalStatements(d, s._id, NOW) ?? []).map((st) => portalStatement(d, s._id, st.month, NOW)) };
      assert.deepEqual(findForbiddenKeys(out), [], s._id);
      if (s.terms !== 'partner') assert.deepEqual(upfrontSafe(out), [], s._id);
    }
  });

  it('M5 keeps staff-only text off a partner statement', () => {
    const d = db();
    for (const st of portalStatements(d, 'sup_7', NOW) ?? []) {
      const full = portalStatement(d, 'sup_7', st.month, NOW)!;
      for (const l of full.lines) {
        assert.equal('flag' in l && l.flag !== undefined, false);
        if (l.kind === 'loss') assert.equal(l.note, 'Lost in our care');
      }
    }
  });

  it('M1 lets a removed person be invited again and sign in', () => {
    const d = db();
    const user = d.portalUsers.find((u) => u._id === 'pu_1')!;
    removePortalUser(d, user._id);
    const inv = invitePortalUser(d, 'sup_7', { name: user.name, email: user.email }, NOW);
    const token = (inv.data as { invite_link: string }).invite_link.split('token=')[1];
    assert.equal(acceptInvite(d, token, 'longenough', NOW).status, 200);
    assert.equal(portalLogin(d, user.email).status, 200);
  });

  it('M3 refuses an invite at a deactivated supplier', () => {
    const d = db();
    d.suppliers.find((s) => s._id === 'sup_8')!.is_active = false;
    const inv = invitePortalUser(d, 'sup_8', { name: 'New', email: 'new@mamatee.ng' }, NOW);
    const token = (inv.data as { invite_link: string }).invite_link.split('token=')[1];
    assert.deepEqual(acceptInvite(d, token, 'longenough', NOW).data, { message: 'This supplier no longer has portal access. Ask Fudfarmer.' });
  });

  it('M4 counts statement months in Lagos days, as staff do', () => {
    // 23:30 UTC on 30 Nov is 00:30 on 1 Dec in Lagos: November has ended.
    const st = portalStatements(db(), 'sup_7', new Date('2026-11-30T23:30:00Z'))!;
    assert.notEqual(st.find((x) => x.month === '2026-11')?.status, 'Open');
  });
});

describe('per-product commission in the portal', () => {
  it('shows a partner each product\'s commission, and a pay up front supplier none', () => {
    const d = db();
    const ade = portalProducts(d, 'sup_7');
    assert.deepEqual(ade.map((p) => p.commissionPct).sort(), [15, 18]);
    assert.ok(portalProducts(d, 'sup_1').every((p) => p.commissionPct === undefined));
    assert.equal((portalMe(d, 'pu_1').data as { supplier: { commissionPct?: number } }).supplier.commissionPct, undefined);
  });

  it('shows a partner the shelf price their earnings come from, and a pay up front supplier none', () => {
    const d = db();
    const ade = portalProducts(d, 'sup_7');
    assert.deepEqual(ade.map((p) => p.shelfPrice).sort(), [7500, 85000]);
    for (const p of ade) assert.equal(p.comparison.own, Math.round(p.shelfPrice! * (100 - p.commissionPct!)) / 100);
    assert.ok(portalProducts(d, 'sup_1').every((p) => !('shelfPrice' in p)));
  });
});
