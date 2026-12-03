/**
 * Mock answers for supplier profiles: the supplier's own profile in the portal, saving it, and every bank change
 * (from the portal or from staff), which is recorded in a history, raised to staff as a notification, and emailed to
 * the supplier. Rules come from lib/supplier-profile.ts. Kept apart from handler.ts so `npm test` can load it.
 */
import type { ApiSupplier } from '@/types/api';
import type { CrmNotification } from '@/lib/kitchen-types';
import type { PortalProfile } from '../portal-types';
import { bankChangeEmail, bankChanged, maskAccount, normaliseAccountNumber, profileComplete, profileErrors, type SupplierProfile } from '../supplier-profile';
import type { PortalDb } from './portal';

export type ProfileDb = PortalDb & {
  notifications: CrmNotification[];
  sentEmails: { to: string[]; subject: string; lines: string[]; at: string }[];
};
type Result = { status: number; data: unknown };
type ApiBank = NonNullable<ApiSupplier['bank']>;

/** The supplier's profile in the shape the rules check. */
export function profileOf(s: ApiSupplier): Partial<SupplierProfile> {
  return {
    businessName: s.business_name ?? s.name, businessType: s.business_type, address: s.address,
    registrationNumber: s.registration_number, tin: s.tin, contactPerson: s.contact_person, phone: s.phone, email: s.email,
    bankName: s.bank?.bank_name, accountNumber: s.bank?.account_number, accountName: s.bank?.account_name,
  };
}

export const isProfileComplete = (s: ApiSupplier) => profileComplete(profileOf(s));

/** Who a bank change is emailed to: the supplier's email and everyone with active portal access. */
function alertEmails(db: PortalDb, s: ApiSupplier): string[] {
  const list = [s.email, ...db.portalUsers.filter((u) => u.supplier_id === s._id && u.status === 'active').map((u) => u.email)];
  return [...new Set(list.filter((e): e is string => !!e).map((e) => e.trim().toLowerCase()))];
}

/** GET portal/profile: the supplier's own details only (no rating, notes, terms or commission). */
export function portalProfile(db: PortalDb, supplierId: string): PortalProfile {
  const s = db.suppliers.find((x) => x._id === supplierId)!;
  const p = profileOf(s);
  return {
    businessName: p.businessName ?? '', businessType: p.businessType, address: p.address ?? '',
    registrationNumber: p.registrationNumber, tin: p.tin, contactPerson: p.contactPerson ?? '', phone: p.phone ?? '', email: p.email ?? '',
    bankName: p.bankName ?? '', accountNumber: p.accountNumber ?? '', accountName: p.accountName ?? '',
    alertEmails: alertEmails(db, s),
  };
}

/**
 * Set a supplier's bank details. A change of bank or account number is kept in the history, raised to staff and
 * emailed to the supplier; the same details again change nothing.
 */
export function applySupplierBank(db: ProfileDb, supplierId: string, bank: Partial<ApiBank>, by: { name: string; kind: 'supplier' | 'staff' }, now: Date): void {
  const s = db.suppliers.find((x) => x._id === supplierId);
  if (!s) return;
  const next = { bank_name: bank.bank_name ?? '', account_number: normaliseAccountNumber(bank.account_number), account_name: (bank.account_name ?? '').trim() };
  const old = s.bank;
  const changed = bankChanged(old ? { bankName: old.bank_name, accountNumber: old.account_number } : undefined, { bankName: next.bank_name, accountNumber: next.account_number });
  s.bank = { ...next, updated_at: changed ? now.toISOString() : old?.updated_at, updated_by: changed ? by.name : old?.updated_by };
  if (!changed) return;
  const at = now.toISOString();
  s.bank_history = [...(s.bank_history ?? []), {
    changed_at: at, changed_by: by.name, by_kind: by.kind, bank_name: next.bank_name,
    old_last4: old?.account_number ? normaliseAccountNumber(old.account_number).slice(-4) : undefined, new_last4: next.account_number.slice(-4),
  }];
  db.notifications.unshift({
    _id: `notif_bank_${Date.now().toString(36)}`, type: 'supplier.bank_changed', title: `${s.name} changed their bank details`,
    body: `${by.kind === 'supplier' ? `${by.name} at ${s.name}` : by.name} set ${next.bank_name} ${maskAccount(next.account_number)}. Check before the next payment.`,
    link: `/suppliers?supplier=${s._id}`, critical: true, readAt: null, createdAt: at,
  });
  const mail = bankChangeEmail({
    supplierName: s.name, to: alertEmails(db, s),
    oldBank: old ? { bankName: old.bank_name, accountNumber: old.account_number } : undefined,
    newBank: { bankName: next.bank_name, accountNumber: next.account_number }, byName: by.name, at,
  });
  db.sentEmails.unshift({ ...mail, at });
}

type ProfileBody = Partial<Pick<ApiSupplier, 'business_name' | 'business_type' | 'address' | 'registration_number' | 'tin' | 'contact_person' | 'phone' | 'email'>> & { bank?: Partial<ApiBank> } & Record<string, unknown>;

/** PUT portal/profile: only the profile fields; anything else in the body (rating, terms, notes) is ignored. */
export function savePortalProfile(db: ProfileDb, supplierId: string, userId: string, body: ProfileBody, now: Date): Result {
  const s = db.suppliers.find((x) => x._id === supplierId);
  if (!s) return { status: 404, data: { message: 'No such supplier.' } };
  const draft: Partial<SupplierProfile> = {
    businessName: body.business_name, businessType: body.business_type, address: body.address, registrationNumber: body.registration_number,
    tin: body.tin, contactPerson: body.contact_person, phone: body.phone, email: body.email,
    bankName: body.bank?.bank_name, accountNumber: body.bank?.account_number, accountName: body.bank?.account_name,
  };
  const errors = profileErrors(draft);
  if (Object.keys(errors).length) return { status: 400, data: { message: Object.values(errors)[0], errors } };
  const t = (v?: string) => v?.trim() || undefined;
  Object.assign(s, {
    business_name: t(body.business_name), business_type: t(body.business_type), address: t(body.address),
    registration_number: t(body.registration_number), tin: t(body.tin), contact_person: t(body.contact_person), phone: t(body.phone), email: t(body.email),
  });
  const person = db.portalUsers.find((u) => u._id === userId)?.name ?? 'the supplier';
  applySupplierBank(db, supplierId, body.bank ?? {}, { name: person, kind: 'supplier' }, now);
  if (!s.profile_completed_at) s.profile_completed_at = now.toISOString();
  return { status: 200, data: portalProfile(db, supplierId) };
}
