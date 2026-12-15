'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useSavePortalProfile } from '@/hooks/use-portal';
import type { PortalProfile } from '@/lib/portal';
import { NIGERIAN_BANKS, bankChanged, maskAccount, normaliseAccountNumber, profileErrors, type SupplierProfile } from '@/lib/supplier-profile';
import { SupplierBusinessType } from '@/types';
import { FilterSelect } from '@/components/filter-select';
import { ConfirmDialog, FormField } from '@/components/app';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const BUSINESS_TYPES = Object.values(SupplierBusinessType);

function Section({ title, description, children }: Readonly<{ title: string; description?: string; children: React.ReactNode }>) {
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 md:p-5">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * The supplier's own profile: business, main contact and bank details. Used to complete the profile on first sign-in
 * (`setup`) and to edit it from My profile. Changes apply straight away; a bank change is emailed to the supplier.
 */
export function ProfileForm({ profile, setup, onSaved }: Readonly<{ profile: PortalProfile; setup?: boolean; onSaved?: () => void }>) {
  const save = useSavePortalProfile();
  const [form, setForm] = useState<Partial<SupplierProfile>>(() => ({ ...profile }));
  const [submitted, setSubmitted] = useState(false);
  const [confirmBank, setConfirmBank] = useState(false);
  const errors = profileErrors(form);
  const show = (k: keyof SupplierProfile) => (submitted ? errors[k] ?? null : null);
  const set = (p: Partial<SupplierProfile>) => setForm((f) => ({ ...f, ...p }));
  // Everyone on record now, and the new email if it changes: all are told about a change.
  const alertTo = [...new Set([...profile.alertEmails, ...(form.email?.trim() ? [form.email.trim().toLowerCase()] : [])])];
  const bankWillChange = !!profile.accountNumber && bankChanged({ bankName: profile.bankName, accountNumber: profile.accountNumber }, { bankName: form.bankName, accountNumber: form.accountNumber });

  const send = () => {
    save.mutate({
      business_name: form.businessName!.trim(), business_type: form.businessType || undefined, address: form.address!.trim(),
      registration_number: form.registrationNumber?.trim() || undefined, tin: form.tin?.trim() || undefined,
      contact_person: form.contactPerson!.trim(), phone: form.phone!.trim(), email: form.email!.trim(),
      bank: { bank_name: form.bankName!, account_number: normaliseAccountNumber(form.accountNumber), account_name: form.accountName!.trim() },
    }, {
      onSuccess: () => {
        toast.success(setup ? 'Profile complete. Welcome to your portal.' : bankWillChange ? `Saved. We emailed ${alertTo.join(', ')} about the bank change.` : 'Profile saved.');
        setConfirmBank(false);
        onSaved?.();
      },
      onError: (e) => { toast.error(e.message); setConfirmBank(false); },
    });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length) return;
    if (bankWillChange) setConfirmBank(true);
    else send();
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Section title="Business">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Business name" htmlFor="profile-business" required error={show('businessName')}>
            <Input id="profile-business" value={form.businessName ?? ''} onChange={(e) => set({ businessName: e.target.value })} aria-invalid={!!show('businessName') || undefined} />
          </FormField>
          <FormField label="Business type" htmlFor="profile-type">
            <FilterSelect id="profile-type" value={form.businessType || 'none'} onChange={(v) => set({ businessType: v === 'none' ? undefined : v })} options={[{ value: 'none', label: 'Choose a type' }, ...BUSINESS_TYPES.map((t) => ({ value: t, label: t }))]} />
          </FormField>
        </div>
        <FormField label="Business address" htmlFor="profile-address" required error={show('address')}>
          <Input id="profile-address" value={form.address ?? ''} onChange={(e) => set({ address: e.target.value })} aria-invalid={!!show('address') || undefined} />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="CAC registration number" htmlFor="profile-rc" hint="Optional, such as RC 1234567.">
            <Input id="profile-rc" value={form.registrationNumber ?? ''} onChange={(e) => set({ registrationNumber: e.target.value })} />
          </FormField>
          <FormField label="TIN" htmlFor="profile-tin" hint="Optional.">
            <Input id="profile-tin" value={form.tin ?? ''} onChange={(e) => set({ tin: e.target.value })} />
          </FormField>
        </div>
      </Section>

      <Section title="Main contact" description="Who Fudfarmer contacts about deliveries, issues and payments.">
        <FormField label="Name" htmlFor="profile-contact" required error={show('contactPerson')}>
          <Input id="profile-contact" value={form.contactPerson ?? ''} onChange={(e) => set({ contactPerson: e.target.value })} aria-invalid={!!show('contactPerson') || undefined} />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Phone (WhatsApp)" htmlFor="profile-phone" required error={show('phone')}>
            <Input id="profile-phone" type="tel" inputMode="tel" value={form.phone ?? ''} onChange={(e) => set({ phone: e.target.value })} aria-invalid={!!show('phone') || undefined} />
          </FormField>
          <FormField label="Email" htmlFor="profile-email" required error={show('email')}>
            <Input id="profile-email" type="email" inputMode="email" value={form.email ?? ''} onChange={(e) => set({ email: e.target.value })} aria-invalid={!!show('email') || undefined} />
          </FormField>
        </div>
      </Section>

      <Section title="Bank details" description="Where Fudfarmer pays you. If they change, we email everyone with access to your portal.">
        <FormField label="Bank" htmlFor="profile-bank" required error={show('bankName')}>
          <FilterSelect id="profile-bank" value={form.bankName || 'none'} onChange={(v) => set({ bankName: v === 'none' ? undefined : v })} options={[{ value: 'none', label: 'Choose the bank' }, ...NIGERIAN_BANKS.map((b) => ({ value: b, label: b }))]} />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Account number" htmlFor="profile-account" required hint="10 digits." error={show('accountNumber')}>
            <Input id="profile-account" inputMode="numeric" autoComplete="off" value={form.accountNumber ?? ''} onChange={(e) => set({ accountNumber: e.target.value })} aria-invalid={!!show('accountNumber') || undefined} />
          </FormField>
          <FormField label="Account name" htmlFor="profile-account-name" required error={show('accountName')}>
            <Input id="profile-account-name" value={form.accountName ?? ''} onChange={(e) => set({ accountName: e.target.value })} aria-invalid={!!show('accountName') || undefined} />
          </FormField>
        </div>
      </Section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {submitted && Object.keys(errors).length > 0 && <p role="alert" className="text-xs text-destructive">Fill in the fields marked above.</p>}
        <Button type="submit" loading={save.isPending && !confirmBank}>{setup ? 'Save and continue' : 'Save changes'}</Button>
      </div>

      {confirmBank && (
        <ConfirmDialog
          tone="default"
          title="Change your bank details?"
          message={<>Fudfarmer will pay into {form.bankName} {maskAccount(form.accountNumber)} from now on, instead of {profile.bankName} {maskAccount(profile.accountNumber)}. We&apos;ll email {alertTo.join(', ')} to confirm the change.</>}
          confirmLabel="Change bank details"
          busy={save.isPending}
          onCancel={() => setConfirmBank(false)}
          onConfirm={send}
        />
      )}
    </form>
  );
}
