'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useRejectProposal, useRequestProposalChanges } from '@/hooks/use-proposals';
import { isConflict } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { DEFAULT_COMMISSION } from '@/lib/partner-suppliers';
import { changeRequestError, commissionSplit, type ProposalChange, type StaffProposal } from '@/lib/product-proposals';
import { ConfirmDialog, FormField, FormSheet } from '@/components/app';
import { ProposalChanges, perUnit } from '@/components/product-proposal-parts';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

type Props = Readonly<{ proposal: StaffProposal; onClose: () => void; onDone: () => void }>;

/** Send an offer back with a note and, for a partner, a commission rate they can agree to in one click. */
export function ProposalChangesForm({ proposal: p, since, onStale, onClose, onDone }: Props & Readonly<{
  /** What the supplier changed while this was being written, after a refused send. */
  since?: ProposalChange[];
  onStale: () => void;
}>) {
  const partner = p.supplierTerms === 'partner';
  // Their price meant something else before they became a partner, so there are no earnings to show yet.
  const termsChanged = p.supplierTerms !== p.terms;
  const send = useRequestProposalChanges();
  const [note, setNote] = useState('');
  const [rate, setRate] = useState('');
  const suggested = partner && rate !== '' ? Number(rate) : undefined;
  const error = changeRequestError({ note, suggestedCommission: suggested }, partner ? 'partner' : 'upfront', p.details.commissionPct);
  const rateError = suggested != null ? changeRequestError({ note: 'x', suggestedCommission: suggested }, 'partner', p.details.commissionPct) : null;

  return (
    <FormSheet
      title="Request changes"
      description={`${p.supplierName} sees this in their portal and by email, edits ${p.details.name} and sends it back.`}
      onClose={onClose}
      onSubmit={() => send.mutate({ id: p.id, version: p.version, note: note.trim(), suggestedCommission: suggested }, {
        onSuccess: () => { toast.success(`Changes requested from ${p.supplierName}.`); onDone(); },
        onError: (e) => { toast.error(e.message); if (isConflict(e)) onStale(); },
      })}
      submitLabel="Send request"
      submitting={send.isPending}
      disabledReason={error?.replace(/\.$/, '')}
    >
      {since && (
        <div role="status" className="space-y-1 rounded-xl border border-warning/40 bg-warning/5 p-3 text-sm">
          <p className="font-medium">{p.supplierName} changed this while you were writing</p>
          <ProposalChanges changes={since} />
          <p className="text-muted-foreground">Your note is kept. Check it still applies, then send it.</p>
        </div>
      )}
      <FormField label="What needs to change" htmlFor="changes-note" required hint={`${p.supplierName} reads this word for word. Your name is not shown.`}>
        <Textarea id="changes-note" rows={4} value={note} onChange={(e) => setNote(e.target.value)} data-autofocus />
      </FormField>
      {partner && (
        <FormField
          label="Suggest a commission rate (%)" htmlFor="changes-rate" error={rateError}
          hint={termsChanged ? `Optional. ${DEFAULT_COMMISSION}% or more. They also have to give a shelf price, since they are now a partner.` : suggested != null
            ? `They would earn ${formatMoney(commissionSplit(p.details.price, suggested).earns)} per ${perUnit(p.details.unit)} at ${formatMoney(p.details.price)}.`
            : `Optional. They offer ${p.details.commissionPct != null ? `${p.details.commissionPct}%` : 'no rate yet'}. Yours must be ${DEFAULT_COMMISSION}% or more, and they can agree in one click.`}
        >
          <Input id="changes-rate" type="number" inputMode="decimal" min={DEFAULT_COMMISSION} max={100} step="0.5" value={rate} onChange={(e) => setRate(e.target.value)} aria-invalid={!!rateError || undefined} />
        </FormField>
      )}
    </FormSheet>
  );
}

/** Reject for good: a reason the supplier sees, then a confirm. */
export function ProposalRejectForm({ proposal: p, onClose, onDone }: Props) {
  const reject = useRejectProposal();
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <FormSheet
        title={`Reject ${p.details.name}`}
        description="To ask for a better price or rate instead, request changes."
        onClose={onClose}
        onSubmit={() => setConfirming(true)}
        submitLabel="Reject product"
        submitting={reject.isPending}
        disabledReason={reason.trim() ? null : 'Give a reason'}
      >
        <FormField label="Reason" htmlFor="reject-reason" required hint={`${p.supplierName} reads this word for word. Your name is not shown.`}>
          <Textarea id="reject-reason" rows={4} value={reason} onChange={(e) => setReason(e.target.value)} data-autofocus />
        </FormField>
      </FormSheet>
      {confirming && (
        <ConfirmDialog
          title={`Reject ${p.details.name}?`}
          message={`This is final. ${p.supplierName} is emailed your reason and would have to offer it again as a new product.`}
          confirmLabel="Reject product"
          busy={reject.isPending}
          onCancel={() => setConfirming(false)}
          onConfirm={() => reject.mutate({ id: p.id, version: p.version, reason: reason.trim() }, {
            onSuccess: () => { toast.success(`${p.details.name} rejected.`); onDone(); },
            // Only a changed or already answered offer closes the form; anything else keeps the reason to try again.
            onError: (e) => { toast.error(e.message); if (isConflict(e)) onClose(); else setConfirming(false); },
          })}
        />
      )}
    </>
  );
}
