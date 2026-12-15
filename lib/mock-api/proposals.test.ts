import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as data from './data';
import { findForbiddenKeys, upfrontSafe } from '../portal';
import type { ProductProposal, ProposalDetails } from '../product-proposals';
import { portalProducts } from './portal';
import {
  acceptProposal, acceptSuggestedRate, portalProposals, recordCommissionChange, rejectProposal, requestProposalChanges,
  staffProposals, stockedProducts, submitProposal, updateProposal, withdrawProposal, type ProposalDb,
} from './proposals';

const NOW = new Date('2026-12-15T10:00:00.000Z');
const db = (): ProposalDb => ({
  ...data,
  suppliers: data.suppliers.map((s) => ({ ...s })),
  products: data.products.map((p) => ({ ...p })),
  stockLogs: [...data.stockLogs],
  portalUsers: data.portalUsers.map((u) => ({ ...u })),
  notifications: [],
  sentEmails: [],
  proposals: [],
});
const prawns: ProposalDetails = { name: 'Tiger Prawns', category: 'Seafood', unit: 'Kg', price: 10_000, commissionPct: 18 };
const croaker: ProposalDetails = { name: 'Croaker Fish', category: 'Fish', unit: 'Cartons', cartonWeight: 20, price: 38_000 };
const staff = { name: 'Funmi Balogun' };

/** Ade Farms (partner) offers prawns. */
function offered(d: ProposalDb, details = prawns, sup = 'sup_7', user = 'pu_1'): ProductProposal {
  const r = submitProposal(d, sup, user, details, NOW);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return d.proposals.find((p) => p.id === (r.data as { id: string }).id)!;
}
const msg = (r: { data: unknown }) => (r.data as { message: string }).message;

describe('offering a product', () => {
  it('stores it, alerts staff, and answers with the supplier view', () => {
    const d = db();
    const p = offered(d);
    assert.equal(p.status, 'waiting');
    assert.equal(p.version, 1);
    assert.equal(p.history[0].by, 'Adeola Bankole');
    assert.equal(d.notifications.length, 1);
    assert.equal(d.notifications[0].type, 'supplier.product_offered');
    assert.equal(d.notifications[0].link, `/suppliers?tab=reviews&proposal=${p.id}`);
    assert.equal(d.products.length, data.products.length, 'no product exists yet');
  });

  it('refuses a partner without a commission rate, and a second open offer of the same product', () => {
    const d = db();
    assert.equal(msg(submitProposal(d, 'sup_7', 'pu_1', { ...prawns, commissionPct: undefined }, NOW)), 'Enter a commission rate.');
    offered(d);
    assert.equal(msg(submitProposal(d, 'sup_7', 'pu_1', { ...prawns, name: 'tiger prawns' }, NOW)), "You've already offered this product.");
    // Another supplier may offer the same product.
    assert.equal(submitProposal(d, 'sup_8', 'pu_3', prawns, NOW).status, 200);
  });

  it('drops a commission rate sent by a pay up front supplier', () => {
    const d = db();
    const p = offered(d, { ...croaker, commissionPct: 20 }, 'sup_1', 'pu_2');
    assert.equal(p.details.commissionPct, undefined);
  });
});

describe('requesting changes and answering', () => {
  it('sends the note and rate, emails the supplier, and compares the resubmitted version', () => {
    const d = db();
    const p = offered(d);
    assert.equal(msg(requestProposalChanges(d, p.id, { version: 1, note: '' }, staff, NOW)), 'Say what needs to change.');
    assert.equal(requestProposalChanges(d, p.id, { version: 1, note: 'Lower the price', suggestedCommission: 22 }, staff, NOW).status, 200);
    assert.equal(p.status, 'changes');
    assert.deepEqual(d.sentEmails[0].to, ['hello@adefarms.ng', 'partner@adefarms.ng']);
    assert.ok(d.sentEmails[0].lines.includes('Suggested commission rate: 22%'));

    const r = updateProposal(d, 'sup_7', 'pu_1', p.id, { version: 1, details: { ...prawns, price: 9_000 } }, NOW);
    assert.equal(r.status, 200);
    assert.equal(p.status, 'waiting');
    assert.equal(p.version, 2);
    assert.equal(p.reviewNote, undefined);
    assert.equal(p.suggestedCommission, undefined);
    assert.equal(p.reviewedDetails!.price, 10_000);
    const last = p.history.at(-1)!;
    assert.equal(last.kind, 'resubmitted');
    assert.deepEqual(last.changes, [{ label: 'Shelf price', from: '₦10,000', to: '₦9,000' }]);
    assert.equal(d.notifications.length, 2, 'staff are alerted again');
  });

  it('takes the suggested rate in one step and changes nothing else', () => {
    const d = db();
    const p = offered(d);
    requestProposalChanges(d, p.id, { version: 1, note: 'Our rate is higher', suggestedCommission: 22 }, staff, NOW);
    assert.equal(acceptSuggestedRate(d, 'sup_7', 'pu_1', p.id, { version: 1 }, NOW).status, 200);
    assert.deepEqual(p.details, { ...prawns, commissionPct: 22, allowCredit: false });
    assert.equal(p.status, 'waiting');
    assert.equal(p.version, 2);
    // There is nothing left to take.
    assert.equal(acceptSuggestedRate(d, 'sup_7', 'pu_1', p.id, { version: 2 }, NOW).status, 409);
  });

  it('keeps a note while the supplier edits before any review', () => {
    const d = db();
    const p = offered(d);
    updateProposal(d, 'sup_7', 'pu_1', p.id, { version: 1, details: { ...prawns, price: 9_500 } }, NOW);
    assert.equal(p.history.at(-1)!.kind, 'edited');
    assert.equal(p.reviewedDetails, undefined);
  });
});

describe('two people at once', () => {
  it("refuses a supplier's save made before the change request arrived, so they read the note first", () => {
    const d = db();
    const p = offered(d);
    requestProposalChanges(d, p.id, { version: 1, note: 'Lower the price' }, staff, NOW);
    const r = updateProposal(d, 'sup_7', 'pu_1', p.id, { version: 1, status: 'waiting', details: { ...prawns, price: 9_900 } }, NOW);
    assert.equal(r.status, 409);
    assert.equal(msg(r), 'Fudfarmer asked for changes while you were editing. Read their note first.');
    assert.equal(p.status, 'changes');
    assert.equal(p.reviewNote, 'Lower the price');
  });
  it('refuses a save over a colleague\'s newer version', () => {
    const d = db();
    const p = offered(d);
    updateProposal(d, 'sup_7', 'pu_1', p.id, { version: 1, details: { ...prawns, price: 9_500 } }, NOW);
    const r = updateProposal(d, 'sup_7', 'pu_1', p.id, { version: 1, details: prawns }, NOW);
    assert.equal(r.status, 409);
    assert.equal(msg(r), 'This product changed since you opened it. Check the latest details.');
    assert.equal(p.details.price, 9_500);
  });
  it('lets staff decide only once', () => {
    const d = db();
    const p = offered(d);
    acceptProposal(d, p.id, { version: 1, hubId: 'hub_lagos' }, staff, NOW);
    const r = acceptProposal(d, p.id, { version: 1, hubId: 'hub_lagos' }, staff, NOW);
    assert.equal(r.status, 409);
    assert.equal(msg(r), 'This product has already been accepted.');
    assert.equal(d.products.length, data.products.length + 1);
  });
});

describe('who can touch a proposal', () => {
  it("answers 404 for another supplier's proposal", () => {
    const d = db();
    const p = offered(d);
    assert.equal(updateProposal(d, 'sup_1', 'pu_2', p.id, { version: 1, details: croaker }, NOW).status, 404);
    assert.equal(withdrawProposal(d, 'sup_1', 'pu_2', p.id, { version: 1 }, NOW).status, 404);
    assert.equal(acceptSuggestedRate(d, 'sup_1', 'pu_2', p.id, { version: 1 }, NOW).status, 404);
    assert.equal(portalProposals(d, 'sup_1').length, 0);
  });

  it('refuses changes after a final decision', () => {
    const d = db();
    const p = offered(d);
    rejectProposal(d, p.id, { version: 1, reason: 'No freezer space' }, staff, NOW);
    const r = updateProposal(d, 'sup_7', 'pu_1', p.id, { version: 1, details: prawns }, NOW);
    assert.equal(r.status, 409);
    assert.equal(msg(r), 'Fudfarmer has already rejected this product.');
    assert.equal(acceptProposal(d, p.id, { version: 1, hubId: 'hub_lagos' }, staff, NOW).status, 409);
  });

  it('hides a withdrawn offer from the supplier and stops a decision on it', () => {
    const d = db();
    const p = offered(d);
    assert.equal(withdrawProposal(d, 'sup_7', 'pu_1', p.id, { version: 1 }, NOW).status, 200);
    assert.equal(portalProposals(d, 'sup_7').length, 0);
    assert.equal(msg(acceptProposal(d, p.id, { version: 1, hubId: 'hub_lagos' }, staff, NOW)), 'Ade Farms withdrew this product.');
  });
});

describe('accepting', () => {
  it('creates a partner product with the agreed price and rate, whatever else the request says', () => {
    const d = db();
    const p = offered(d, { ...prawns, allowCredit: true });
    const body = { version: 1, hubId: 'hub_lagos', name: 'Tiger Prawns (Ade Farms)', minStock: 4, sellingPrice: 1, commissionPct: 90, price: 1 };
    const r = acceptProposal(d, p.id, body, staff, NOW);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const made = d.products.find((x) => x._id === p.productId)!;
    assert.equal(made.name, 'Tiger Prawns (Ade Farms)');
    assert.equal(made.partner_supplier_id, 'sup_7');
    assert.equal(made.base_selling_price, 10_000);
    assert.equal(made.commission_pct, 18);
    assert.equal(made.allow_credit, true);
    assert.equal(made.current_stock, 0);
    assert.equal(made.avg_unit_cost, 0);
    assert.equal(made.min_stock_level, 4);
    assert.equal(p.sellingPrice, undefined);
    assert.equal(new Set(d.products.map((x) => x.sku)).size <= d.products.length, true);
    assert.ok(!data.products.some((x) => x.sku === made.sku), 'a new SKU');
    assert.equal(d.sentEmails[0].subject, 'Tiger Prawns was accepted');
    // The partner sees it in Products at once, with its own rate.
    assert.equal(portalProducts(d, 'sup_7').find((x) => x.sku === made.sku)!.commissionPct, 18);
  });

  it('keeps the carton and per kg shelf prices apart', () => {
    const d = db();
    const p = offered(d, { ...prawns, unit: 'Cartons', cartonWeight: 10, price: 95_000, kgPrice: 10_000 });
    acceptProposal(d, p.id, { version: 1, hubId: 'hub_lagos' }, staff, NOW);
    const made = d.products.find((x) => x._id === p.productId)!;
    assert.deepEqual([made.carton_price, made.base_selling_price, made.carton_weight], [95_000, 10_000, 10]);
  });

  it('creates a pay up front product at our selling price, which the supplier never sees', () => {
    const d = db();
    const p = offered(d, croaker, 'sup_1', 'pu_2');
    assert.equal(msg(acceptProposal(d, p.id, { version: 1, hubId: 'hub_lagos' }, staff, NOW)), 'Enter our selling price.');
    assert.equal(acceptProposal(d, p.id, { version: 1, hubId: 'hub_lagos', sellingPrice: 45_123, sellingKgPrice: 2_417 }, staff, NOW).status, 200);
    const made = d.products.find((x) => x._id === p.productId)!;
    assert.equal(made.carton_price, 45_123);
    assert.equal(made.supplier_id, 'sup_1');
    assert.equal(made.partner_supplier_id, undefined);
    const seen = JSON.stringify(portalProposals(d, 'sup_1'));
    assert.ok(!seen.includes('45123') && !seen.includes('2417') && !seen.includes('Funmi') && !seen.includes(made._id));
  });

  it('matches a pay up front offer to a product we own, creating nothing', () => {
    const d = db();
    const hake = d.products.find((x) => x.name === 'Hake Fish')!;
    const p = offered(d, croaker, 'sup_1', 'pu_2');
    const bale = d.products.find((x) => x.partner_supplier_id === 'sup_7')!;
    assert.equal(msg(acceptProposal(d, p.id, { version: 1, existingProductId: bale._id }, staff, NOW)), 'Choose a product we own.');
    const before = d.products.length;
    assert.equal(acceptProposal(d, p.id, { version: 1, existingProductId: hake._id }, staff, NOW).status, 200);
    assert.equal(d.products.length, before);
    assert.equal(p.matched, true);
    assert.ok(!JSON.stringify(portalProposals(d, 'sup_1')).includes('Hake'));
    const partnerOffer = offered(d);
    assert.equal(msg(acceptProposal(d, partnerOffer.id, { version: 1, existingProductId: hake._id }, staff, NOW)), "A partner's product can't be matched to one we own.");
  });

  it('refuses a version the supplier has since replaced', () => {
    const d = db();
    const p = offered(d);
    updateProposal(d, 'sup_7', 'pu_1', p.id, { version: 1, details: { ...prawns, price: 12_000 } }, NOW);
    const r = acceptProposal(d, p.id, { version: 1, hubId: 'hub_lagos' }, staff, NOW);
    assert.equal(r.status, 409);
    assert.match(msg(r), /changed this product since you opened it/);
    assert.equal(rejectProposal(d, p.id, { version: 1, reason: 'x' }, staff, NOW).status, 409);
    assert.equal(requestProposalChanges(d, p.id, { version: 1, note: 'x' }, staff, NOW).status, 409);
    assert.equal(d.products.length, data.products.length);
  });

  it('refuses while changes are requested, and for a deactivated supplier', () => {
    const d = db();
    const p = offered(d);
    d.suppliers.find((s) => s._id === 'sup_7')!.is_active = false;
    assert.equal(msg(acceptProposal(d, p.id, { version: 1, hubId: 'hub_lagos' }, staff, NOW)), 'Ade Farms is deactivated. Reactivate them first.');
    d.suppliers.find((s) => s._id === 'sup_7')!.is_active = true;
    requestProposalChanges(d, p.id, { version: 1, note: 'x' }, staff, NOW);
    assert.equal(msg(acceptProposal(d, p.id, { version: 1, hubId: 'hub_lagos' }, staff, NOW)), 'Ade Farms has not answered your change request yet.');
  });

  it('keeps, replaces or drops the photo as staff chose', () => {
    const photo = { ...prawns, imageUrl: 'https://x.test/supplier.jpg' };
    for (const [imageUrl, expected] of [[undefined, photo.imageUrl], ['https://x.test/ours.jpg', 'https://x.test/ours.jpg'], [null, undefined]] as const) {
      const d = db();
      const p = offered(d, photo);
      acceptProposal(d, p.id, { version: 1, hubId: 'hub_lagos', imageUrl }, staff, NOW);
      assert.equal(d.products.find((x) => x._id === p.productId)!.image_url, expected);
    }
  });

  it('refuses an unknown location', () => {
    const d = db();
    const p = offered(d);
    assert.equal(msg(acceptProposal(d, p.id, { version: 1, hubId: 'hub_nowhere' }, staff, NOW)), 'Choose a location.');
  });
});

describe('a supplier switched between partner and pay up front', () => {
  it("can't be accepted on the old terms, and resubmits on the new ones", () => {
    const d = db();
    const p = offered(d);
    d.suppliers.find((s) => s._id === 'sup_7')!.terms = 'upfront';
    assert.equal(msg(acceptProposal(d, p.id, { version: 1, hubId: 'hub_lagos' }, staff, NOW)), 'Ade Farms is now pay up front. Request changes so they can give the right price.');
    assert.equal(requestProposalChanges(d, p.id, { version: 1, note: 'Give us your price' }, staff, NOW).status, 200);
    assert.ok(!/commission/i.test(JSON.stringify(portalProposals(d, 'sup_7'))), 'no commission rate once pay up front');
    assert.equal(updateProposal(d, 'sup_7', 'pu_1', p.id, { version: 1, details: { ...prawns, price: 7_000 } }, NOW).status, 200);
    assert.equal(p.terms, 'upfront');
    assert.equal(p.details.commissionPct, undefined);
  });

  it("won't turn a pay up front price into a shelf price with one click", () => {
    const d = db();
    const s = d.suppliers.find((x) => x._id === 'sup_7')!;
    s.terms = 'upfront';
    const p = offered(d);
    s.terms = 'partner';
    requestProposalChanges(d, p.id, { version: 1, note: 'You are a partner now', suggestedCommission: 20 }, staff, NOW);
    assert.equal(portalProposals(d, 'sup_7').find((x) => x.id === p.id)!.termsChanged, true);
    const r = acceptSuggestedRate(d, 'sup_7', 'pu_1', p.id, { version: 1 }, NOW);
    assert.equal(r.status, 409);
    assert.equal(msg(r), 'You are now a partner. Edit the product to give its shelf price.');
    assert.equal(p.status, 'changes');
    assert.equal(updateProposal(d, 'sup_7', 'pu_1', p.id, { version: 1, details: { ...prawns, price: 9_000, commissionPct: 20 } }, NOW).status, 200);
    assert.equal(portalProposals(d, 'sup_7').find((x) => x.id === p.id)!.termsChanged, undefined);
  });

  it('tells staff how the supplier works with us now, and whether they are active', () => {
    const d = db();
    const p = offered(d);
    const s = d.suppliers.find((x) => x._id === 'sup_7')!;
    s.terms = 'upfront';
    s.is_active = false;
    const seen = staffProposals(d, {}).find((x) => x.id === p.id)!;
    assert.equal(seen.terms, 'partner');
    assert.equal(seen.supplierTerms, 'upfront');
    assert.equal(seen.supplierActive, false);
  });
});

describe('rejecting', () => {
  it('needs a reason, which the supplier sees', () => {
    const d = db();
    const p = offered(d);
    assert.equal(msg(rejectProposal(d, p.id, { version: 1, reason: ' ' }, staff, NOW)), 'Give a reason. The supplier sees it.');
    assert.equal(rejectProposal(d, p.id, { version: 1, reason: 'No freezer space' }, staff, NOW).status, 200);
    assert.equal(portalProposals(d, 'sup_7')[0].reviewNote, 'No freezer space');
    // It can be offered again as a new product.
    assert.equal(submitProposal(d, 'sup_7', 'pu_1', prawns, NOW).status, 200);
  });
});

describe('first delivery', () => {
  it('ends the wait once stock is received after acceptance', () => {
    const d = db();
    const p = offered(d);
    acceptProposal(d, p.id, { version: 1, hubId: 'hub_lagos' }, staff, NOW);
    assert.equal(portalProposals(d, 'sup_7')[0].awaitingDelivery, true);
    d.stockLogs.push({ ...d.stockLogs.find((l) => l.type === 'CONSIGNMENT_IN' && l.supplier_id === 'sup_7')!, _id: 'x', item: p.productId!, date: '2026-12-16T09:00:00.000Z' });
    assert.equal(portalProposals(d, 'sup_7').length, 0, 'delivered products live in the Products list');
  });
});

describe('one product, one list', () => {
  it('keeps an accepted product out of the stocked list until it is delivered', () => {
    const d = db();
    const p = offered(d);
    acceptProposal(d, p.id, { version: 1, hubId: 'hub_lagos' }, staff, NOW);
    const sku = d.products.find((x) => x._id === p.productId)!.sku;
    assert.ok(!stockedProducts(d, 'sup_7').some((x) => x.sku === sku));
    d.stockLogs.push({ ...d.stockLogs.find((l) => l.type === 'CONSIGNMENT_IN' && l.supplier_id === 'sup_7')!, _id: 'first', item: p.productId!, date: '2026-12-16T09:00:00.000Z' });
    assert.ok(stockedProducts(d, 'sup_7').some((x) => x.sku === sku));
  });
});

describe('leaks', () => {
  it('keeps forbidden fields and sales money out of the portal', () => {
    const d = { ...db(), proposals: structuredClone(data.proposals) };
    for (const sup of ['sup_7', 'sup_8', 'sup_1']) assert.deepEqual(findForbiddenKeys(portalProposals(d, sup)), []);
    assert.deepEqual(upfrontSafe(portalProposals(d, 'sup_1')), []);
    assert.ok(!/commission/i.test(JSON.stringify(portalProposals(d, 'sup_1'))));
  });
  it('has sample offers in every state staff act on', () => {
    const d = { ...db(), proposals: structuredClone(data.proposals) };
    const statuses = new Set(staffProposals(d, {}).map((p) => p.status));
    for (const s of ['waiting', 'changes', 'rejected'] as const) assert.ok(statuses.has(s), s);
    assert.ok(staffProposals(d, { status: 'waiting' }).every((p) => p.status === 'waiting'));
    assert.ok(staffProposals(d, { supplierId: 'sup_7' }).every((p) => p.supplierId === 'sup_7'));
  });
});

describe('changing a live commission rate', () => {
  it('emails the partner the old and new rates, once', () => {
    const d = db();
    const fish = d.products.find((x) => x.partner_supplier_id === 'sup_7' && x.commission_pct === 15)!;
    recordCommissionChange(d, fish._id, 18, NOW);
    assert.equal(d.sentEmails.length, 1);
    assert.match(d.sentEmails[0].lines[0], /from 15% to 18%/);
    assert.deepEqual(d.sentEmails[0].to, ['hello@adefarms.ng', 'partner@adefarms.ng']);
    recordCommissionChange(d, fish._id, 18, NOW);
    assert.equal(d.sentEmails.length, 1);
  });
  it('does nothing for a product we own', () => {
    const d = db();
    recordCommissionChange(d, d.products.find((x) => !x.partner_supplier_id)!._id, 18, NOW);
    assert.equal(d.sentEmails.length, 0);
  });
});
