'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useInvitePortalUser, type PortalUser } from '@/hooks/use-queries';
import type { Supplier } from '@/types';
import { inviteError } from '@/lib/portal';
import { FormField, FormSection, FormSheet } from '@/components/app';
import { Input } from '@/components/ui/input';

/** Invite one of the supplier's people to the portal by email. The link works for 7 days. */
export function PortalInviteForm({ supplier, existing, onClose, onInvited }: Readonly<{
  supplier: Supplier;
  existing: PortalUser[];
  onClose: () => void;
  onInvited: (inviteLink?: string) => void;
}>) {
  const invite = useInvitePortalUser();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const error = inviteError({ name, email }, existing);

  const submit = () => {
    setTouched(true);
    if (error) return;
    invite.mutate({ supplierId: supplier.id, name: name.trim(), email: email.trim() }, {
      onSuccess: (r) => { toast.success(`Invite sent to ${email.trim()}.`); onInvited(r.inviteLink); onClose(); },
      onError: (e) => toast.error(e.message),
    });
  };

  return (
    <FormSheet
      title="Invite to portal"
      description={`Someone at ${supplier.name}. They get an email with a link to set a password; the link works for 7 days.`}
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Send invite"
      submitting={invite.isPending}
      disabledReason={error}
    >
      <FormSection title="Person">
        <FormField label="Name" htmlFor="portal-invite-name" required>
          <Input id="portal-invite-name" type="text" value={name} onChange={(e) => setName(e.target.value)} data-autofocus />
        </FormField>
        <FormField label="Email" htmlFor="portal-invite-email" required error={touched && error === 'This person already has access.' ? error : null}>
          <Input id="portal-invite-email" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => setTouched(true)} />
        </FormField>
      </FormSection>
    </FormSheet>
  );
}
