import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  acceptError, changeRequestError, cleanDetails, commissionChangeEmail, commissionSplit, decisionEmail, duplicateOfferError,
  proposalChanges, proposalErrors, proposalTone, staleError, toPortalProposal, type ProductProposal, type ProposalDetails,
} from './product-proposals';

const partner: ProposalDetails = { name: 'Smoked Prawns', category: 'Seafood', unit: 'Kg', price: 10_000, commissionPct: 18 };
const upfront: ProposalDetails = { name: 'Croaker Fish', category: 'Fish', unit: 'Cartons', cartonWeight: 20, price: 38_000 };

const proposal = (over: Partial<ProductProposal> = {}): ProductProposal => ({
  id: 'prop_1', supplierId: 'sup_7', supplierName: 'Ade Farms', terms: 'partner', status: 'waiting', version: 1, details: partner,
  sentAt: '2026-12-10T09:00:00.000Z', updatedAt: '2026-12-10T09:00:00.000Z', history: [], ...over,
});

describe('what a supplier must give', () => {
  it('accepts a complete offer of each kind', () => {
    assert.deepEqual(proposalErrors(partner, 'partner'), {});
    assert.deepEqual(proposalErrors(upfront, 'upfront'), {});
  });

  it('needs a commission rate of 15% to 100% from a partner, per product', () => {
    assert.equal(proposalErrors({ ...partner, commissionPct: undefined }, 'partner').commissionPct, 'Enter a commission rate.');
    assert.equal(proposalErrors({ ...partner, commissionPct: 14.9 }, 'partner').commissionPct, 'Commission must be at least 15%.');
    assert.equal(proposalErrors({ ...partner, commissionPct: 101 }, 'partner').commissionPct, 'Commission cannot be more than 100%.');
    assert.equal(proposalErrors({ ...partner, commissionPct: 15 }, 'partner').commissionPct, undefined);
  });

  it('never asks a pay up front supplier for a commission rate', () => {
    assert.equal(proposalErrors(upfront, 'upfront').commissionPct, undefined);
  });

  it('names each missing field', () => {
    const e = proposalErrors({ name: ' ', category: 'Nope', unit: 'Boxes', price: 0 }, 'upfront');
    assert.equal(e.name, 'Enter the product name.');
    assert.equal(e.category, 'Choose a category.');
    assert.equal(e.unit, 'Choose a unit.');
    assert.equal(e.price, 'Enter your price.');
    assert.equal(proposalErrors({ ...partner, price: NaN }, 'partner').price, 'Enter the shelf price.');
  });

  it('needs the carton weight for cartons, and the price per kg from a partner', () => {
    const carton = { ...partner, unit: 'Cartons' };
    assert.equal(proposalErrors(carton, 'partner').cartonWeight, 'Enter the carton weight.');
    assert.equal(proposalErrors(carton, 'partner').kgPrice, 'Enter the shelf price per kg.');
    assert.equal(proposalErrors({ ...upfront, cartonWeight: undefined }, 'upfront').cartonWeight, 'Enter the carton weight.');
    assert.equal(proposalErrors(upfront, 'upfront').kgPrice, undefined);
  });

  it('refuses a negative monthly supply', () => {
    assert.equal(proposalErrors({ ...partner, monthlySupply: -1 }, 'partner').monthlySupply, 'Enter a number of 0 or more.');
  });
});

describe('cleanDetails', () => {
  it('drops partner terms from a pay up front offer', () => {
    const c = cleanDetails({ ...upfront, commissionPct: 20, allowCredit: true, kgPrice: 2_000 }, 'upfront');
    assert.ok(!('commissionPct' in c) && !('allowCredit' in c) && !('kgPrice' in c));
  });

  it('drops carton fields when the unit is not cartons, and trims and rounds', () => {
    const c = cleanDetails({ ...partner, name: '  Smoked Prawns ', price: 10_000.555, cartonWeight: 5, kgPrice: 9, supplierNote: '  ' }, 'partner');
    assert.equal(c.name, 'Smoked Prawns');
    assert.equal(c.price, 10_000.56);
    assert.ok(!('cartonWeight' in c) && !('kgPrice' in c) && !('supplierNote' in c));
    assert.equal(c.allowCredit, false);
  });

  it('ignores anything that is not a product detail', () => {
    const c = cleanDetails({ ...partner, status: 'accepted', sellingPrice: 1 } as ProposalDetails, 'partner');
    assert.ok(!('status' in c) && !('sellingPrice' in c));
  });
});

describe('commissionSplit', () => {
  it('splits ₦10,000 at 18%', () => {
    assert.deepEqual(commissionSplit(10_000, 18), { earns: 8_200, keeps: 1_800 });
  });
  it('always adds up to the price', () => {
    for (const [price, pct] of [[333.33, 17.5], [0.01, 15], [7_499.99, 22.25]]) {
      const s = commissionSplit(price, pct);
      assert.equal(Math.round((s.earns + s.keeps) * 100) / 100, price);
    }
  });
});

describe('proposalChanges', () => {
  it('lists only what changed, in words', () => {
    const next = { ...partner, price: 9_000, commissionPct: 22, allowCredit: true, imageUrl: 'https://x.test/a.jpg' };
    assert.deepEqual(proposalChanges(partner, next, 'partner'), [
      { label: 'Shelf price', from: '₦10,000', to: '₦9,000' },
      { label: 'Commission rate', from: '18%', to: '22%' },
      { label: 'Credit sales', from: 'Not agreed', to: 'Agreed' },
      { label: 'Photo', from: 'None', to: 'Added' },
    ]);
    assert.deepEqual(proposalChanges(partner, { ...partner }, 'partner'), []);
  });
  it('calls the price by what it is for a pay up front supplier', () => {
    assert.equal(proposalChanges(upfront, { ...upfront, price: 37_000 }, 'upfront')[0].label, 'Price to Fudfarmer');
  });
});

describe('duplicate offers', () => {
  const list = [proposal({ id: 'a' }), proposal({ id: 'b', status: 'rejected', details: { ...partner, name: 'Crayfish' } })];
  it('refuses a second open offer of the same product, whatever the case or spacing', () => {
    assert.equal(duplicateOfferError(list, ' smoked  PRAWNS '), "You've already offered this product.");
  });
  it('allows the offer itself, and one offered before and rejected', () => {
    assert.equal(duplicateOfferError(list, 'Smoked Prawns', 'a'), null);
    assert.equal(duplicateOfferError(list, 'Crayfish'), null);
  });
});

describe('requesting changes', () => {
  it('needs a note', () => {
    assert.equal(changeRequestError({ note: '  ' }, 'partner', 18), 'Say what needs to change.');
    assert.equal(changeRequestError({ note: 'Lower the price' }, 'partner', 18), null);
  });
  it('checks a suggested commission rate', () => {
    assert.equal(changeRequestError({ note: 'x', suggestedCommission: 10 }, 'partner', 18), 'Commission must be at least 15%.');
    assert.equal(changeRequestError({ note: 'x', suggestedCommission: 18 }, 'partner', 18), 'They already offer 18%.');
    assert.equal(changeRequestError({ note: 'x', suggestedCommission: 22 }, 'partner', 18), null);
    assert.equal(changeRequestError({ note: 'x', suggestedCommission: 22 }, 'upfront', undefined), 'Only partners have a commission rate.');
  });
});

describe('accepting', () => {
  it('needs a location, and a selling price for stock we buy', () => {
    assert.equal(acceptError('partner', 'Kg', {}), 'Choose a location.');
    assert.equal(acceptError('partner', 'Kg', { hubId: 'h' }), null);
    assert.equal(acceptError('upfront', 'Kg', { hubId: 'h' }), 'Enter our selling price.');
    assert.equal(acceptError('upfront', 'Cartons', { hubId: 'h', sellingPrice: 45_000 }), 'Enter our selling price per kg.');
    assert.equal(acceptError('upfront', 'Cartons', { hubId: 'h', sellingPrice: 45_000, sellingKgPrice: 2_400 }), null);
  });
  it('matches a product we already sell for pay up front only', () => {
    assert.equal(acceptError('upfront', 'Kg', { existingProductId: 'prod_1' }), null);
    assert.equal(acceptError('partner', 'Kg', { existingProductId: 'prod_1' }), "A partner's product can't be matched to one we own.");
  });
});

describe('stale versions', () => {
  it('refuses a decision made on an older version', () => {
    assert.equal(staleError({ version: 2, supplierName: 'Ade Farms' }, 2), null);
    assert.equal(staleError({ version: 3, supplierName: 'Ade Farms' }, 2), 'Ade Farms changed this product since you opened it. Check the new details.');
    assert.ok(staleError({ version: 1, supplierName: 'Ade Farms' }, undefined));
  });
});

describe('what the supplier sees', () => {
  const p = proposal({
    status: 'accepted', productId: 'prod_9', productName: 'Our Prawns', sellingPrice: 14_000, matched: true,
    history: [
      { at: '1', kind: 'sent', by: 'Adeola Bankole', byKind: 'supplier' },
      { at: '2', kind: 'changes', by: 'Funmi Balogun', byKind: 'staff', note: 'Lower the price', suggestedCommission: 22 },
    ],
  });
  it('hides staff names, our selling price and the matched product', () => {
    const json = JSON.stringify(toPortalProposal(p, true));
    for (const secret of ['Funmi', 'prod_9', 'Our Prawns', '14000', 'sup_7']) assert.ok(!json.includes(secret), secret);
    const out = toPortalProposal(p, true);
    assert.equal(out.history[0].by, 'Adeola Bankole');
    assert.equal(out.history[1].by, 'Fudfarmer');
    assert.equal(out.history[1].note, 'Lower the price');
    assert.equal(out.awaitingDelivery, true);
  });
  it('says awaiting delivery only once accepted', () => {
    assert.equal(toPortalProposal(proposal(), true).awaitingDelivery, false);
  });
  it('shows a pay up front supplier no commission rate, even an old one', () => {
    const switched = proposal({ terms: 'upfront', details: upfront, suggestedCommission: 22, history: [
      { at: '1', kind: 'changes', by: 'F', byKind: 'staff', note: 'n', suggestedCommission: 22, changes: [{ label: 'Commission rate', from: '18%', to: '22%' }] },
    ] });
    assert.ok(!/commission/i.test(JSON.stringify(toPortalProposal(switched, false))));
  });
});

describe('tones', () => {
  it('asks for attention from whoever has to act', () => {
    assert.equal(proposalTone('waiting', 'staff'), 'warning');
    assert.equal(proposalTone('waiting', 'supplier'), 'neutral');
    assert.equal(proposalTone('changes', 'supplier'), 'warning');
    assert.equal(proposalTone('changes', 'staff'), 'neutral');
  });
});

describe('emails', () => {
  it('tells a partner the agreed rate on acceptance', () => {
    const m = decisionEmail({ to: ['a@b.test'], decision: 'accepted', productName: 'Smoked Prawns', terms: 'partner', price: 10_000, commissionPct: 18 });
    assert.equal(m.subject, 'Smoked Prawns was accepted');
    assert.ok(m.lines.some((l) => l.includes('₦10,000') && l.includes('18%')));
  });
  it('carries the note and the suggested rate', () => {
    const m = decisionEmail({ to: [], decision: 'changes', productName: 'Smoked Prawns', terms: 'partner', note: 'Lower the price.', suggestedCommission: 22 });
    assert.equal(m.subject, 'Changes requested: Smoked Prawns');
    assert.ok(m.lines.includes('Lower the price.'));
    assert.ok(m.lines.includes('Suggested commission rate: 22%'));
  });
  it('gives the reason for a rejection', () => {
    const m = decisionEmail({ to: [], decision: 'rejected', productName: 'Mussels', terms: 'upfront', note: 'No freezer space.' });
    assert.equal(m.subject, 'Mussels was not accepted');
    assert.ok(m.lines.includes('No freezer space.'));
  });
  it('gives the old and new rate when a live rate changes', () => {
    const m = commissionChangeEmail({ to: ['a@b.test'], productName: 'Smoked Catfish', oldPct: 15, newPct: 18 });
    assert.equal(m.subject, 'Commission rate changed: Smoked Catfish');
    assert.deepEqual(m.lines, ['The commission rate on Smoked Catfish changed from 15% to 18%.', 'It applies to sales from now on. Earlier sales keep the rate they were sold at.', 'If you did not agree to this, contact Fudfarmer.']);
  });
});
