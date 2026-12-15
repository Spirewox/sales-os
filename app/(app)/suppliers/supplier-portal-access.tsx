'use client';

import { useState } from 'react';
import { Copy, Mail, Send, UserX } from 'lucide-react';
import { toast } from 'sonner';
import { usePortalUsers, useRemovePortalUser, useResendPortalInvite, type PortalUser } from '@/hooks/use-queries';
import { usePermissions } from '@/hooks/use-permissions';
import type { Supplier } from '@/types';
import { formatDate } from '@/lib/format';
import { MOCK_API } from '@/lib/require-api';
import { portalUserLabel } from '@/lib/portal';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, OverflowMenu, StatusBadge, type Tone } from '@/components/app';
import { PortalInviteForm } from './portal-invite-form';

const STATUS_TONE: Record<PortalUser['status'], Tone> = { invited: 'warning', active: 'good', removed: 'neutral' };

/** In mock mode emails aren't sent, so the invite link is shown to copy and share. */
export function MockInviteLink({ link }: Readonly<{ link: string }>) {
  const full = typeof window === 'undefined' ? link : `${window.location.origin}${link}`;
  return (
    <div className="space-y-1.5 rounded-xl border bg-muted/20 p-3">
      <p className="text-xs text-muted-foreground">Mock mode: emails aren&apos;t sent. Share this link.</p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate text-xs">{full}</code>
        <Button variant="outline" size="sm" onClick={() => { void navigator.clipboard.writeText(full); toast.success('Link copied.'); }}>
          <Copy aria-hidden /> Copy link
        </Button>
      </div>
    </div>
  );
}

/**
 * Who at this supplier can sign in to the supplier portal: invite by email, resend a pending invite, or remove
 * access (signed out everywhere). Shown to people with "Give suppliers portal access".
 */
export function SupplierPortalAccess({ supplier }: Readonly<{ supplier: Supplier }>) {
  const { can } = usePermissions();
  const { data: users = [], isLoading } = usePortalUsers(supplier.id);
  const resend = useResendPortalInvite();
  const remove = useRemovePortalUser();
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<PortalUser | null>(null);
  const [link, setLink] = useState<string | null>(null);
  if (!can('suppliers.manage_portal')) return null;
  const now = new Date();
  const people = [...users].sort((a, b) => (a.status === 'removed' ? 1 : 0) - (b.status === 'removed' ? 1 : 0));

  return (
    <section aria-labelledby="supplier-portal" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 id="supplier-portal" className="text-sm font-semibold">Portal access</h3>
          <p className="text-xs text-muted-foreground">
            {supplier.name}&apos;s people can sign in to see their deliveries, products, performance and issues{supplier.terms === 'partner' ? ', and their monthly statements' : ''}. Never our customers or profit.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setInviting(true)} disabled={!supplier.isActive}><Mail aria-hidden /> Invite to portal</Button>
      </div>
      {link && <MockInviteLink link={link} />}
      {isLoading ? (
        <p role="status" className="py-3 text-sm text-muted-foreground">Loading portal access…</p>
      ) : people.length === 0 ? (
        <p className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">No one at {supplier.name} has portal access yet.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {people.map((u) => (
            <li key={u.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                  {u.name}
                  <StatusBadge tone={STATUS_TONE[u.status]}>{portalUserLabel(u, now)}</StatusBadge>
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {u.email}{u.lastSignInAt ? ` · last signed in ${formatDate(u.lastSignInAt, { day: 'numeric', month: 'short' })}` : ''}
                </span>
              </span>
              {u.status !== 'removed' && (
                <OverflowMenu
                  size="sm"
                  label={`Portal access for ${u.name}`}
                  items={[
                    {
                      label: 'Resend invite', icon: <Send />, hidden: u.status !== 'invited',
                      onSelect: () => resend.mutate({ supplierId: supplier.id, userId: u.id }, {
                        onSuccess: (r) => { toast.success(`Invite sent again to ${u.email}.`); if (MOCK_API && r.inviteLink) setLink(r.inviteLink); },
                        onError: (e) => toast.error(e.message),
                      }),
                    },
                    { label: 'Remove access', icon: <UserX />, destructive: true, onSelect: () => setRemoving(u) },
                  ]}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {inviting && (
        <PortalInviteForm
          supplier={supplier}
          existing={users}
          onClose={() => setInviting(false)}
          onInvited={(inviteLink) => { if (MOCK_API && inviteLink) setLink(inviteLink); }}
        />
      )}
      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.name}'s portal access?`}
          message={`They are signed out and can no longer see ${supplier.name}'s portal. You can invite them again later.`}
          confirmLabel="Remove access"
          busy={remove.isPending}
          onCancel={() => setRemoving(null)}
          onConfirm={() => remove.mutate({ supplierId: supplier.id, userId: removing.id }, {
            onSuccess: () => { toast.success(`${removing.name} can no longer sign in.`); setRemoving(null); },
            onError: (e) => toast.error(e.message),
          })}
        />
      )}
    </section>
  );
}
