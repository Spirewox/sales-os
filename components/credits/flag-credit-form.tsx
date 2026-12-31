'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { FormField, FormSheet } from '@/components/app';
import { FilterSelect } from '@/components/filter-select';
import { Textarea } from '@/components/ui/textarea';
import { useSaleDuplicates, useRaiseCreditReview } from '@/hooks/use-credit-reviews';
import { actionProblem, REVIEW_REASONS, SUGGESTED_ACTION, duplicateProblem, type ReviewActionInput, type RaiseReason } from '@/lib/credit-reviews';
import type { SaleCreditRecord } from '@/types/credits';
import { creditProductLabel, fmtExact } from './credit-utils';
import { ReviewActionFields } from './review-action-fields';

/**
 * Flag a credit for review: what is wrong, and what should be done. Reviewers are notified;
 * payments on the credit are paused until one of them decides.
 */
export function FlagCreditForm({ credit, archive = false, onClose }: Readonly<{ credit: SaleCreditRecord; /** Opened from Archive: only the reason is asked for. */ archive?: boolean; onClose: () => void }>) {
  const raise = useRaiseCreditReview();
  const [reason, setReason] = useState<RaiseReason>(archive ? 'not_collecting' : 'wrong_customer');
  const [note, setNote] = useState('');
  const [advised, setAdvised] = useState<ReviewActionInput>({ kind: archive ? 'archive' : SUGGESTED_ACTION.wrong_customer });
  const [actionTouched, setActionTouched] = useState(false);

  const { data: duplicates } = useSaleDuplicates(credit.sale.id, advised.kind === 'void_sale');
  const problem = !note.trim() ? (archive ? 'Say why' : 'Say what is wrong') : actionProblem(advised, credit.customerId) ?? duplicateProblem(advised, duplicates);

  const submit = async () => {
    if (problem) return;
    try {
      await raise.mutateAsync({ creditId: credit.id, reason, note: note.trim(), advised });
      toast.success(archive ? 'Sent for review. It is archived once a reviewer approves, and payments on this item are paused until then.' : 'Flagged for review. Reviewers have been told, and payments on this item are paused.');
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : archive ? 'Could not send this for review.' : 'Could not flag this credit.');
    }
  };

  return (
    <FormSheet
      title={archive ? 'Archive this credit' : 'Flag for review'}
      description={`${creditProductLabel(credit)}, ${fmtExact(credit.amountOwed)} owed`}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={archive ? 'Send for review' : 'Flag for review'}
      submitting={raise.isPending}
      disabledReason={problem}
    >
      {!archive && <FormField label="What is wrong" htmlFor="flag-reason" required>
        <FilterSelect
          id="flag-reason"
          value={reason}
          onChange={(r) => {
            setReason(r as RaiseReason);
            // Suggest the usual action for the reason until the person picks one themselves.
            if (!actionTouched) setAdvised({ kind: SUGGESTED_ACTION[r as RaiseReason] });
          }}
          options={REVIEW_REASONS}
        />
      </FormField>}
      <FormField label={archive ? 'Why archive it' : 'Details'} htmlFor="flag-note" required hint={archive ? 'Shown with the archived credit. For example, the customer moved away and cannot be reached.' : "What happened, so the reviewer can check it. For example, which customer actually bought it."}>
        <Textarea id="flag-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} />
      </FormField>
      {!archive && <ReviewActionFields
        idPrefix="flag"
        saleId={credit.sale.id}
        label="What should be done"
        value={advised}
        onChange={(next) => { setActionTouched(true); setAdvised(next); }}
        currentCustomerId={credit.customerId}
        minDueDate={credit.dueDate}
      />}
      <p className="text-sm text-muted-foreground">
        {archive && 'The customer still owes this. Once approved, it leaves the outstanding and overdue figures and takes no payments until someone restores it. '}
        Anyone who can review flagged credits is told. Until one of them decides, nobody can record a payment, write off or change the due date on this item.
      </p>
    </FormSheet>
  );
}
