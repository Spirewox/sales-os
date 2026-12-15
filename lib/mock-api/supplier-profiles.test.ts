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
    // The save also changed the contact email and phone, so staff get both alerts.
    assert.equal(d.notifications.length, notes + 2);
    assert.deepEqual(d.notifications.slice(0, 2).map((n) => n.type), ['supplier.bank_changed', 'supplier.contact_changed']);
    assert.equal(d.sentEmails.filter((m) => m.subject.includes('bank')).length, 1);
    // The address on record before the save is always told, as well as the new one.
    const bankMail = d.sentEmails.find((m) => m.subject.includes('bank'))!;
    assert.deepEqual([...bankMail.to].sort(), ['accounts@atlanticcold.ng', 'sales@atlanticcoldstores.ng', 'supplier@atlanticcold.ng']);
  });

  it('sends nothing when the bank did not change', () => {
    const d = db();
    savePortalProfile(d, 'sup_1', 'pu_2', profile, NOW);
    savePortalProfile(d, 'sup_1', 'pu_2', { ...profile, address: 'Tin Can, Lagos' }, NOW);
    assert.equal(d.suppliers.find((x) => x._id === 'sup_1')!.bank_history?.length, 1);
    assert.equal(d.sentEmails.filter((m) => m.subject.includes('bank')).length, 1);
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

  it('C1 tells the old address when the email and bank change in one save', () => {
    const d = db();
    const before = portalProfile(d, 'sup_7').alertEmails;
    savePortalProfile(d, 'sup_7', 'pu_1', { ...profile, business_name: 'Ade Farms Ltd', email: 'evil@attacker.io', phone: '09099999999', bank: { bank_name: 'Opay', account_number: '9999999999', account_name: 'Ade Farms' } }, NOW);
    const bankMail = d.sentEmails.find((m) => m.subject.includes('bank'))!;
    for (const e of before) assert.ok(bankMail.to.includes(e), e);
    assert.ok(bankMail.to.includes('evil@attacker.io'));
  });

  it('C1 alerts the old address when only the contact email or phone changes', () => {
    const d = db();
    savePortalProfile(d, 'sup_7', 'pu_1', { ...portalBody(d, 'sup_7'), email: 'evil@attacker.io' }, NOW);
    const mail = d.sentEmails[0];
    assert.equal(mail.subject, 'Your contact details at Fudfarmer were changed');
    assert.ok(mail.to.includes('hello@adefarms.ng'));
    assert.ok(mail.lines.some((l) => l.includes('evil@attacker.io')));
    assert.equal(d.notifications[0].type, 'supplier.contact_changed');
  });

  it('M2 merges a partial staff bank update instead of blanking the rest', () => {
    const d = db();
    applySupplierBank(d, 'sup_7', { account_number: '5555555555' }, { name: 'Funmi Balogun', kind: 'staff' }, NOW);
    const s = d.suppliers.find((x) => x._id === 'sup_7')!;
    assert.equal(s.bank?.bank_name, 'Access Bank');
    assert.equal(s.bank?.account_name, 'Ade Farms Ltd');
  });
});

/** The current profile as a portal save body. */
function portalBody(d: ProfileDb, id: string) {
  const p = portalProfile(d, id);
  return {
    business_name: p.businessName, business_type: p.businessType, address: p.address, registration_number: p.registrationNumber, tin: p.tin,
    contact_person: p.contactPerson, phone: p.phone, email: p.email, bank: { bank_name: p.bankName, account_number: p.accountNumber, account_name: p.accountName },
  };
}
