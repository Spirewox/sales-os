'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { FormField, FormSheet } from '@/components/app';
import { FilterSelect } from '@/components/filter-select';
import { Textarea } from '@/components/ui/textarea';
import { ReviewActionFields } from '@/components/credits/review-action-fields';
import { useSaleDuplicates, useRaiseSaleReview } from '@/hooks/use-credit-reviews';
import { actionKindsFor, actionProblem, REVIEW_REASONS, SUGGESTED_ACTION, duplicateProblem, type ReviewActionInput, type RaiseReason } from '@/lib/credit-reviews';
import { formatMoney } from '@/lib/format';
import type { Sale } from '@/types';
import { saleRef } from './sales-utils';

/**
 * Flag a sale for review: what is wrong, and what should be done (voiding it is one option).
 * Reviewers are told. Until one decides, the sale cannot be edited or voided. A sale with a credit
 * is flagged as its credit, so it also pauses payments and can be written off or given more time.
 */
export function FlagSaleForm({ sale, credit, onClose }: Readonly<{
  sale: Sale;
  /** The sale's live credit, if any. */
  credit?: { dueDate?: string } | null;
  onClose: () => void;
}>) {
  const raise = useRaiseSaleReview();
  const kinds = actionKindsFor(credit ? 'credit' : 'sale');
  const [reason, setReason] = useState<RaiseReason>('not_a_sale');
  const [note, setNote] = useState('');
  const [advised, setAdvised] = useState<ReviewActionInput>({ kind: SUGGESTED_ACTION.not_a_sale });
  const [actionTouched, setActionTouched] = useState(false);

  const { data: duplicates } = useSaleDuplicates(sale.id, advised.kind === 'void_sale');
  const problem = !note.trim() ? 'Say what is wrong' : actionProblem(advised, sale.customerId || undefined) ?? duplicateProblem(advised, duplicates);

  const submit = async () => {
    if (problem) return;
    try {
      await raise.mutateAsync({ saleId: sale.id, reason, note: note.trim(), advised });
      toast.success(credit
        ? 'Flagged for review. Reviewers have been told; the sale and payments on its credit are paused.'
        : 'Flagged for review. Reviewers have been told; the sale cannot be changed until one decides.');
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not flag this sale.');
    }
  };

  return (
    <FormSheet
      title="Flag for review"
      description={`Sale #${saleRef(sale.id)}, ${sale.customerName}, ${formatMoney(sale.amount)}`}
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Flag for review"
      submitting={raise.isPending}
      disabledReason={problem}
    >
      <FormField label="What is wrong" htmlFor="flag-sale-reason" required>
        <FilterSelect
          id="flag-sale-reason"
          value={reason}
          onChange={(r) => {
            setReason(r as RaiseReason);
            // Suggest the usual action for the reason until the person picks one themselves.
            const suggested = SUGGESTED_ACTION[r as RaiseReason];
            if (!actionTouched) setAdvised({ kind: kinds.includes(suggested) ? suggested : 'other' });
          }}
          options={REVIEW_REASONS}
        />
      </FormField>
      <FormField label="Details" htmlFor="flag-sale-note" required hint="What happened, so the reviewer can check it. For example, that it was entered twice.">
        <Textarea id="flag-sale-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} />
      </FormField>
      <ReviewActionFields
        idPrefix="flag-sale"
        saleId={sale.id}
        label="What should be done"
        value={advised}
        onChange={(next) => { setActionTouched(true); setAdvised(next); }}
        currentCustomerId={sale.customerId || undefined}
        minDueDate={credit?.dueDate}
        kinds={kinds}
      />
      <p className="text-sm text-muted-foreground">
        Anyone who can review flags is told. Until one of them decides, nobody can edit or void this sale{credit ? ' or record a payment on its credit' : ''}.
      </p>
    </FormSheet>
  );
}
