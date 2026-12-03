import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as data from './data';
import { findForbiddenKeys } from '../portal';
import { portalMe } from './portal';
import { applySupplierBank, portalProfile, savePortalProfile, type ProfileDb } from './supplier-profiles';

const NOW = new Date('2026-12-03T10:00:00Z');
const db = (): ProfileDb => ({
  ...data,
  suppliers: data.suppliers.map((s) => ({ ...s, bank_history: [...(s.bank_history ?? [])] })),
  portalUsers: data.portalUsers.map((u) => ({ ...u })),
  notifications: [...data.notifications],
  sentEmails: [],
});
const profile = {
  business_name: 'Atlantic Cold Stores Ltd', business_type: 'Importer', address: 'Apapa Wharf, Lagos', contact_person: 'Chuka Obi',
  phone: '08031234567', email: 'accounts@atlanticcold.ng', registration_number: 'RC 123456',
  bank: { bank_name: 'Zenith Bank', account_number: '1234 567 890', account_name: 'Atlantic Cold Stores Ltd' },
};

describe('supplier profiles', () => {
  it('knows whose profile is complete', () => {
    const d = db();
    assert.equal((portalMe(d, 'pu_1').data as { supplier: { profileComplete: boolean } }).supplier.profileComplete, true);
    assert.equal((portalMe(d, 'pu_2').data as { supplier: { profileComplete: boolean } }).supplier.profileComplete, false);
  });

  it('completes a profile, records the bank change, notifies staff and emails the supplier', () => {
    const d = db();
    const notes = d.notifications.length;
    const res = savePortalProfile(d, 'sup_1', 'pu_2', { ...profile, rating: 1, commission_pct: 50, notes: 'hacked', terms: 'partner', payment_terms: 'Net 7 Days' }, NOW);
    assert.equal(res.status, 200);
    const s = d.suppliers.find((x) => x._id === 'sup_1')!;
    assert.ok(s.profile_completed_at);
    assert.equal(s.bank?.account_number, '1234567890');
    assert.equal(s.rating, data.suppliers.find((x) => x._id === 'sup_1')!.rating);
    assert.equal(s.terms, 'upfront');
    assert.equal(s.notes, data.suppliers.find((x) => x._id === 'sup_1')!.notes);
    assert.equal(s.payment_terms, data.suppliers.find((x) => x._id === 'sup_1')!.payment_terms);
    assert.equal(s.bank_history?.length, 1);
    assert.equal(s.bank_history![0].by_kind, 'supplier');
    assert.equal(s.bank_history![0].new_last4, '7890');
    assert.equal(d.notifications.length, notes + 1);
    assert.equal(d.notifications[0].type, 'supplier.bank_changed');
    assert.equal(d.sentEmails.length, 1);
    assert.deepEqual([...d.sentEmails[0].to].sort(), ['accounts@atlanticcold.ng', 'supplier@atlanticcold.ng']);
  });

  it('sends nothing when the bank did not change', () => {
    const d = db();
    savePortalProfile(d, 'sup_1', 'pu_2', profile, NOW);
    savePortalProfile(d, 'sup_1', 'pu_2', { ...profile, address: 'Tin Can, Lagos' }, NOW);
    assert.equal(d.suppliers.find((x) => x._id === 'sup_1')!.bank_history?.length, 1);
    assert.equal(d.sentEmails.length, 1);
  });

  it('refuses an incomplete profile, field by field', () => {
    const res = savePortalProfile(db(), 'sup_1', 'pu_2', { ...profile, bank: { bank_name: 'Zenith Bank', account_number: '123', account_name: '' } }, NOW);
    assert.equal(res.status, 400);
    assert.deepEqual((res.data as { errors: Record<string, string> }).errors, { accountNumber: 'Account numbers have 10 digits.', accountName: 'Enter the account name.' });
  });

  it('shows the supplier their own profile and nothing staff-only', () => {
    const p = portalProfile(db(), 'sup_7');
    assert.deepEqual(findForbiddenKeys(p), []);
    assert.equal(p.bankName, 'Access Bank');
  });

  it('records a staff bank change as staff', () => {
    const d = db();
    applySupplierBank(d, 'sup_7', { bank_name: 'Wema Bank', account_number: '5555555555', account_name: 'Ade Farms' }, { name: 'Funmi Balogun', kind: 'staff' }, NOW);
    const s = d.suppliers.find((x) => x._id === 'sup_7')!;
    assert.equal(s.bank_history?.at(-1)?.by_kind, 'staff');
    assert.equal(d.sentEmails[0].lines[0], 'Your bank details were changed on 3 Dec 2026 by Funmi Balogun.');
  });
});
