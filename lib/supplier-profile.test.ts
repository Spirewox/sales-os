import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NIGERIAN_BANKS, bankChangeEmail, bankChanged, maskAccount, normaliseAccountNumber, profileComplete, profileErrors, supplierBankBody, type SupplierProfile } from './supplier-profile';

const full: SupplierProfile = {
  businessName: 'Ade Farms', address: 'Epe, Lagos', contactPerson: 'Adeola Bankole', phone: '08051234567', email: 'hello@adefarms.ng',
  bankName: 'Access Bank', accountNumber: '0123456789', accountName: 'Ade Farms Ltd',
};

test('every required field has its message', () => {
  assert.deepEqual(profileErrors({}), {
    businessName: 'Enter the business name.', address: 'Enter the business address.', contactPerson: 'Enter the contact name.',
    phone: 'Enter a phone number.', email: 'Enter a valid email.', bankName: 'Choose the bank.',
    accountNumber: 'Account numbers have 10 digits.', accountName: 'Enter the account name.',
  });
  assert.deepEqual(profileErrors(full), {});
  assert.equal(profileComplete(full), true);
  assert.equal(profileErrors({ ...full, email: 'nope' }).email, 'Enter a valid email.');
  assert.equal(profileErrors({ ...full, accountNumber: '12345' }).accountNumber, 'Account numbers have 10 digits.');
  assert.equal(profileErrors({ ...full, bankName: 'Bank of Nowhere' }).bankName, 'Choose the bank.');
});

test('account numbers are normalised, not refused, and masked to the last 4', () => {
  assert.equal(normaliseAccountNumber('0123 456-789'), '0123456789');
  assert.deepEqual(profileErrors({ ...full, accountNumber: '0123 456-789' }), {});
  assert.equal(maskAccount('0123456789'), '•••• 6789');
  assert.equal(maskAccount(''), '');
});

test('only the bank or account number counts as a bank change', () => {
  assert.equal(bankChanged({ bankName: 'Access Bank', accountNumber: '0123456789' }, { bankName: 'Access Bank', accountNumber: '0123 456 789' }), false);
  assert.equal(bankChanged({ bankName: 'Access Bank', accountNumber: '0123456789' }, { bankName: 'Zenith Bank', accountNumber: '0123456789' }), true);
  assert.equal(bankChanged(undefined, { bankName: 'Access Bank', accountNumber: '0123456789' }), true);
  assert.ok(NIGERIAN_BANKS.includes('Access Bank') && NIGERIAN_BANKS.includes('Zenith Bank'));
});

test('the bank change email shows the last 4 digits only', () => {
  const mail = bankChangeEmail({
    supplierName: 'Ade Farms', to: ['hello@adefarms.ng', 'partner@adefarms.ng'],
    oldBank: { bankName: 'Access Bank', accountNumber: '0123456789' }, newBank: { bankName: 'Zenith Bank', accountNumber: '9876543210' },
    byName: 'Adeola Bankole', at: '2026-12-03T10:00:00Z',
  });
  assert.equal(mail.subject, 'Your bank details at Fudfarmer were changed');
  assert.deepEqual(mail.to, ['hello@adefarms.ng', 'partner@adefarms.ng']);
  assert.deepEqual(mail.lines, [
    'Your bank details were changed on 3 Dec 2026 by Adeola Bankole.',
    'Old account: Access Bank •••• 6789',
    'New account: Zenith Bank •••• 3210',
    "If this wasn't you, contact Fudfarmer straight away.",
  ]);
  assert.ok(!mail.lines.join(' ').includes('0123456789'));
  const first = bankChangeEmail({ supplierName: 'X', to: [], oldBank: undefined, newBank: { bankName: 'Zenith Bank', accountNumber: '9876543210' }, byName: 'Y', at: '2026-12-03T10:00:00Z' });
  assert.equal(first.lines[1], 'Old account: none');
});

test('bank fields are sent only by staff allowed to edit them', () => {
  assert.deepEqual(supplierBankBody({ bankName: 'Access Bank', accountNumber: '0123 456 789', accountName: 'A' }, false), {});
  assert.deepEqual(supplierBankBody({ bankName: 'Access Bank', accountNumber: '0123 456 789', accountName: 'A' }, true), {
    bank: { bank_name: 'Access Bank', account_number: '0123456789', account_name: 'A' },
  });
  assert.deepEqual(supplierBankBody({}, true), {});
});

test('I3 a bank change in the last 14 days is flagged before paying', async () => {
  const { recentBankChange } = await import('./supplier-profile');
  const now = new Date('2026-12-03T10:00:00Z');
  assert.equal(recentBankChange('2026-11-25T10:00:00Z', now), true);
  assert.equal(recentBankChange('2026-11-10T10:00:00Z', now), false);
  assert.equal(recentBankChange(undefined, now), false);
});
