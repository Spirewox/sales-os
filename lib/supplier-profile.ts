/**
 * A supplier's own profile: what they complete when onboarded and can edit from the portal, bank details included.
 * Pure so `npm test` can load it. Design: docs/superpowers/specs/2026-12-03-supplier-profiles-design.md
 */

/** Nigerian banks with NUBAN (10 digit) accounts. */
export const NIGERIAN_BANKS: readonly string[] = [
  'Access Bank', 'Citibank Nigeria', 'Ecobank Nigeria', 'Fidelity Bank', 'First Bank of Nigeria', 'First City Monument Bank (FCMB)',
  'Globus Bank', 'Guaranty Trust Bank (GTBank)', 'Jaiz Bank', 'Keystone Bank', 'Kuda Microfinance Bank', 'Lotus Bank',
  'Moniepoint Microfinance Bank', 'Opay', 'Optimus Bank', 'Palmpay', 'Parallex Bank', 'Polaris Bank', 'Premium Trust Bank',
  'Providus Bank', 'Signature Bank', 'Stanbic IBTC Bank', 'Standard Chartered Bank', 'Sterling Bank', 'SunTrust Bank',
  'Taj Bank', 'Titan Trust Bank', 'Union Bank of Nigeria', 'United Bank for Africa (UBA)', 'Unity Bank', 'Wema Bank',
  'Zenith Bank',
];

export type SupplierProfile = {
  businessName: string;
  businessType?: string;
  address: string;
  registrationNumber?: string;
  tin?: string;
  contactPerson: string;
  phone: string;
  email: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
};

type BankRef = { bankName?: string; accountNumber?: string };

/** Digits only: "0123 456-789" → "0123456789". */
export function normaliseAccountNumber(s: string | undefined | null): string {
  return String(s ?? '').replace(/\D/g, '');
}

const blank = (s?: string | null) => !String(s ?? '').trim();

/** Every missing or invalid required field, with the message to show beside it. */
export function profileErrors(p: Partial<SupplierProfile>): Partial<Record<keyof SupplierProfile, string>> {
  const e: Partial<Record<keyof SupplierProfile, string>> = {};
  if (blank(p.businessName)) e.businessName = 'Enter the business name.';
  if (blank(p.address)) e.address = 'Enter the business address.';
  if (blank(p.contactPerson)) e.contactPerson = 'Enter the contact name.';
  if (String(p.phone ?? '').replace(/\D/g, '').length < 7) e.phone = 'Enter a phone number.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(p.email ?? '').trim())) e.email = 'Enter a valid email.';
  if (!p.bankName || !NIGERIAN_BANKS.includes(p.bankName)) e.bankName = 'Choose the bank.';
  if (normaliseAccountNumber(p.accountNumber).length !== 10) e.accountNumber = 'Account numbers have 10 digits.';
  if (blank(p.accountName)) e.accountName = 'Enter the account name.';
  return e;
}

export function profileComplete(p: Partial<SupplierProfile>): boolean {
  return Object.keys(profileErrors(p)).length === 0;
}

/** "•••• 6789". */
export function maskAccount(n: string | undefined | null): string {
  const d = normaliseAccountNumber(n);
  return d ? `•••• ${d.slice(-4)}` : '';
}

/** A different bank or account number; the account name alone doesn't count. */
export function bankChanged(old: BankRef | undefined, next: BankRef): boolean {
  if (!old?.accountNumber) return !!next.accountNumber;
  return old.bankName !== next.bankName || normaliseAccountNumber(old.accountNumber) !== normaliseAccountNumber(next.accountNumber);
}

/** The email sent when bank details change, to the supplier's email and everyone with portal access. */
export function bankChangeEmail(a: { supplierName: string; to: string[]; oldBank?: BankRef; newBank: BankRef; byName: string; at: string }): { to: string[]; subject: string; lines: string[] } {
  const when = new Date(a.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' });
  const account = (b?: BankRef) => (b?.accountNumber ? `${b.bankName ?? ''} ${maskAccount(b.accountNumber)}`.trim() : 'none');
  return {
    to: a.to,
    subject: 'Your bank details at Fudfarmer were changed',
    lines: [
      `Your bank details were changed on ${when} by ${a.byName}.`,
      `Old account: ${account(a.oldBank)}`,
      `New account: ${account(a.newBank)}`,
      "If this wasn't you, contact Fudfarmer straight away.",
    ],
  };
}

/** The bank part of a staff supplier update; nothing without permission or without bank details. */
export function supplierBankBody(f: { bankName?: string; accountNumber?: string; accountName?: string }, canEditBank: boolean): Record<string, unknown> {
  if (!canEditBank || (!f.bankName && !f.accountNumber && !f.accountName)) return {};
  return { bank: { bank_name: f.bankName, account_number: normaliseAccountNumber(f.accountNumber), account_name: f.accountName?.trim() } };
}

/** Bank changes in this many days are flagged on Record payment. */
export const RECENT_BANK_CHANGE_DAYS = 14;

export function recentBankChange(updatedAt: string | undefined, now: Date, days = RECENT_BANK_CHANGE_DAYS): boolean {
  if (!updatedAt) return false;
  return now.getTime() - new Date(updatedAt).getTime() < days * 86_400_000;
}

/** A change to the contact email or phone: where alerts and WhatsApp checks go, so it is alerted like a bank change. */
export function contactChanged(old: { email?: string; phone?: string }, next: { email?: string; phone?: string }): boolean {
  const e = (s?: string) => (s ?? '').trim().toLowerCase();
  const p = (s?: string) => (s ?? '').replace(/\D/g, '');
  return e(old.email) !== e(next.email) || p(old.phone) !== p(next.phone);
}

/** The email sent to the old and new addresses when the contact email or phone changes. */
export function contactChangeEmail(a: { to: string[]; old: { email?: string; phone?: string }; next: { email?: string; phone?: string }; byName: string; at: string }): { to: string[]; subject: string; lines: string[] } {
  const when = new Date(a.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' });
  const lines = [`Your contact details were changed on ${when} by ${a.byName}.`];
  if ((a.old.email ?? '').toLowerCase() !== (a.next.email ?? '').toLowerCase()) lines.push(`Email: ${a.old.email || 'none'} to ${a.next.email || 'none'}`);
  if ((a.old.phone ?? '').replace(/\D/g, '') !== (a.next.phone ?? '').replace(/\D/g, '')) lines.push(`Phone: ${a.old.phone || 'none'} to ${a.next.phone || 'none'}`);
  lines.push("If this wasn't you, contact Fudfarmer straight away.");
  return { to: a.to, subject: 'Your contact details at Fudfarmer were changed', lines };
}
