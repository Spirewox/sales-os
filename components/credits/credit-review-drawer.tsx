'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Check, ExternalLink, Undo2, X } from 'lucide-react';
import { ConfirmDialog, EntityDrawer, FormField, FormSheet, OverflowMenu, StatusBadge } from '@/components/app';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useCancelCreditReview, useCreditReview, useDecideCreditReview } from '@/hooks/use-credit-reviews';
import { actionProblem, REVIEW_STATUS_LABEL, type CreditReview, type ReviewAction, type ReviewActionInput } from '@/lib/credit-reviews';
import { fmtExact, formatDate } from './credit-utils';
import { ReviewActionFields } from './review-action-fields';

const statusTone = (s: CreditReview['status']) => (s === 'open' || s === 'applying' ? 'warning' : s === 'approved' ? 'good' : 'neutral');

/** An action in words, with what it needs (the customer, amount or date). */
function describe(a: ReviewAction | undefined) {
  if (!a) return 'No action given';
  if (a.kind === 'move_to_customer' && a.customerName) return `${a.label}: ${a.customerName}`;
  if (a.kind === 'correct_amount' && a.amount != null) return `${a.label}: ${fmtExact(a.amount)}`;
  if (a.kind === 'extend_due_date' && a.dueDate) return `${a.label}: ${formatDate(a.dueDate)}`;
  return a.label;
}

/** A flagged credit's review: what is wrong, what was advised, and the decision. */
export function CreditReviewDrawer({ reviewId, onClose }: Readonly<{ reviewId: string | null; onClose: () => void }>) {
  if (!reviewId) return null;
  return <ReviewBody key={reviewId} reviewId={reviewId} onClose={onClose} />;
}

function ReviewBody({ reviewId, onClose }: Readonly<{ reviewId: string; onClose: () => void }>) {
  const { data: review, isLoading, isError } = useCreditReview(reviewId);
  const decide = useDecideCreditReview();
  const cancel = useCancelCreditReview();
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [other, setOther] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  if (!review) {
    return (
      <EntityDrawer onClose={onClose} width="md" title={isError ? 'Review unavailable' : 'Loading review…'} loading={isLoading}>
        {isError ? <p className="text-sm text-muted-foreground">This review could not be loaded, or it is at a location you can&apos;t see.</p> : null}
      </EntityDrawer>
    );
  }

  const open = review.status === 'open';
  const run = async (input: { decision: 'approve' | 'reject'; action?: ReviewActionInput; note?: string }, done: () => void) => {
    try {
      const { message } = await decide.mutateAsync({ id: review.id, ...input });
      toast.success(message || (input.decision === 'approve' ? 'Approved.' : 'Rejected.'));
      done();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save the decision.');
    }
  };

  return (
    <>
      <EntityDrawer
        onClose={onClose}
        width="md"
        title={`Flagged credit: ${review.customerName}`}
        subtitle={`${review.reasonLabel}, raised by ${review.raisedByName} on ${formatDate(review.raisedAt)}`}
        status={<StatusBadge tone={statusTone(review.status)}>{REVIEW_STATUS_LABEL[review.status]}</StatusBadge>}
        actions={open && review.canDecide ? (
          <>
            <Button size="control" onClick={() => setConfirmApprove(true)}><Check aria-hidden /> Approve</Button>
            <Button size="control" variant="outline" onClick={() => setOther(true)}>Approve another action</Button>
            <Button size="control" variant="outline" onClick={() => setRejecting(true)}><X aria-hidden /> Reject</Button>
          </>
        ) : undefined}
        overflow={open && (review.raisedByMe || review.canDecide) ? (
          <OverflowMenu
            label={`More actions for the review of ${review.customerName}`}
            items={[{ label: 'Withdraw review', icon: <Undo2 />, destructive: true, onSelect: () => setWithdrawing(true) }]}
          />
        ) : undefined}
        stats={[
          { label: 'Owed when flagged', value: fmtExact(review.amountOwed) },
          { label: 'Raised', value: formatDate(review.raisedAt) },
        ]}
      >
        <div className="space-y-5 text-sm">
          <section className="space-y-1" aria-labelledby="review-wrong">
            <h3 id="review-wrong" className="font-semibold">What is wrong</h3>
            <p><span className="font-medium">{review.reasonLabel}.</span> {review.note}</p>
          </section>
          <section className="space-y-1" aria-labelledby="review-advised">
            <h3 id="review-advised" className="font-semibold">Advised action</h3>
            <p>{describe(review.advised)}</p>
          </section>
          {open && !review.canDecide && (
            <p className="rounded-md border bg-muted/40 p-3 text-muted-foreground">
              {review.raisedByMe
                ? 'You raised this flag, so someone else who can review flagged credits decides it. Payments on this item are paused until then.'
                : 'Waiting for someone who can review flagged credits. Payments on this item are paused until then.'}
            </p>
          )}
          {!open && review.decidedByName && (
            <section className="space-y-1" aria-labelledby="review-decision">
              <h3 id="review-decision" className="font-semibold">Decision</h3>
              <p>{REVIEW_STATUS_LABEL[review.status]} by {review.decidedByName}{review.decidedAt ? ` on ${formatDate(review.decidedAt)}` : ''}.</p>
              {review.applied && <p>Applied: {describe(review.applied)}.</p>}
              {review.outcome && <p className="text-muted-foreground">{review.outcome}</p>}
              {review.decisionNote && <p className="text-muted-foreground italic">{review.decisionNote}</p>}
            </section>
          )}
          <Link href={`/credits?customer=${encodeURIComponent(review.customerId)}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
            Open {review.customerName}&apos;s credits <ExternalLink size={14} aria-hidden />
          </Link>
        </div>
      </EntityDrawer>

      {confirmApprove && (
        <ConfirmDialog
          title="Approve the advised action?"
          message={<>This will {describe(review.advised).charAt(0).toLowerCase() + describe(review.advised).slice(1)}. It is saved in the audit trail under your name, and {review.raisedByName} is told.</>}
          confirmLabel="Approve"
          tone="default"
          busy={decide.isPending}
          onCancel={() => setConfirmApprove(false)}
          onConfirm={() => run({ decision: 'approve' }, () => setConfirmApprove(false))}
        />
      )}
      {other && <OtherActionForm review={review} busy={decide.isPending} onClose={() => setOther(false)} onSubmit={(action, note) => run({ decision: 'approve', action, note }, () => setOther(false))} />}
      {rejecting && <RejectForm review={review} busy={decide.isPending} onClose={() => setRejecting(false)} onSubmit={(note) => run({ decision: 'reject', note }, () => setRejecting(false))} />}
      {withdrawing && (
        <ConfirmDialog
          title="Withdraw this review?"
          message="The flag is removed and payments on this item can go ahead again. Nothing else changes."
          confirmLabel="Withdraw review"
          busy={cancel.isPending}
          onCancel={() => setWithdrawing(false)}
          onConfirm={async () => {
            try {
              await cancel.mutateAsync(review.id);
              toast.success('Review withdrawn.');
              setWithdrawing(false);
            } catch (e) {
              toast.error(e instanceof Error ? e.message : 'Could not withdraw the review.');
            }
          }}
        />
      )}
    </>
  );
}

function OtherActionForm({ review, busy, onClose, onSubmit }: Readonly<{ review: CreditReview; busy: boolean; onClose: () => void; onSubmit: (action: ReviewActionInput, note: string) => void }>) {
  const [action, setAction] = useState<ReviewActionInput>({ kind: review.advised.kind === 'other' ? 'write_off' : 'other' });
  const [note, setNote] = useState('');
  return (
    <FormSheet
      title="Approve another action"
      description={`Instead of: ${describe(review.advised)}`}
      onClose={onClose}
      onSubmit={() => onSubmit(action, note.trim())}
      submitLabel="Approve and apply"
      submitting={busy}
      disabledReason={actionProblem(action, review.customerId)}
    >
      <ReviewActionFields idPrefix="review-other" label="Action to apply" value={action} onChange={setAction} currentCustomerId={review.customerId} />
      <FormField label="Note (optional)" htmlFor="review-other-note" hint="Why this action instead. The person who flagged it sees this.">
        <Textarea id="review-other-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} />
      </FormField>
    </FormSheet>
  );
}

function RejectForm({ review, busy, onClose, onSubmit }: Readonly<{ review: CreditReview; busy: boolean; onClose: () => void; onSubmit: (note: string) => void }>) {
  const [note, setNote] = useState('');
  return (
    <FormSheet
      title="Reject the flag"
      description={`${review.customerName}: ${review.reasonLabel}`}
      onClose={onClose}
      onSubmit={() => onSubmit(note.trim())}
      submitLabel="Reject"
      submitting={busy}
      disabledReason={note.trim() ? null : 'Say why it is rejected'}
    >
      <FormField label="Why it is rejected" htmlFor="review-reject-note" required hint={`${review.raisedByName} is told. The credit is unchanged and payments can go ahead again.`}>
        <Textarea id="review-reject-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} />
      </FormField>
    </FormSheet>
  );
}
