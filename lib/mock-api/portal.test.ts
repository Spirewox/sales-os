import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as data from './data';
import { findForbiddenKeys, upfrontSafe } from '../portal';
import {
  acceptInvite, invitePortalUser, portalDeliveries, portalIssues, portalLogin, portalMe, portalOverview, portalPerformance,
  portalProducts, portalStatement, portalStatements, removePortalUser, type PortalDb,
} from './portal';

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
});

describe('supplier portal responses', () => {
  for (const sup of ['sup_7', 'sup_1']) {
    it(`never leak a forbidden field or another supplier (${sup})`, () => {
      const d = db();
      const out = everything(d, sup);
      assert.deepEqual(findForbiddenKeys(out), []);
      const json = JSON.stringify(out);
      for (const other of d.suppliers.filter((s) => s._id !== sup)) {
        assert.ok(!json.includes(`"${other._id}"`), `${sup} shows ${other._id}`);
        assert.ok(!json.includes(other.name), `${sup} shows ${other.name}`);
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
    assert.deepEqual(res.data, { message: 'This link has expired. Ask FudFarmer to send a new one.' });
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
