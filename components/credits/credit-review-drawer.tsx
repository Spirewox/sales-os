'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Check, ExternalLink, Undo2, X } from 'lucide-react';
import { ConfirmDialog, EntityDrawer, FormField, FormSheet, OverflowMenu, StatusBadge } from '@/components/app';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useCancelCreditReview, useCancelSaleReview, useCreditReview, useDecideCreditReview, useSaleDuplicates, useSaleReview } from '@/hooks/use-credit-reviews';
import { actionKindsFor, actionProblem, duplicateProblem, REVIEW_STATUS_LABEL, reviewSaleRef, type CreditReview, type ReviewAction, type ReviewActionInput, type ReviewedSale } from '@/lib/credit-reviews';
import { formatDateTime } from '@/lib/format';
import { fmtExact, formatDate } from './credit-utils';
import { OfflineChecks } from './offline-checks';
import { ReviewActionFields } from './review-action-fields';

const statusTone = (s: CreditReview['status']) => (s === 'open' || s === 'applying' ? 'warning' : s === 'approved' ? 'good' : 'neutral');

/** An action in words, with what it needs (the customer, amount or date). */
function describe(a: ReviewAction | undefined) {
  if (!a) return 'No action given';
  if (a.kind === 'move_to_customer' && a.customerName) return `${a.label}: ${a.customerName}`;
  if (a.kind === 'correct_amount' && a.amount != null) return `${a.label}: ${fmtExact(a.amount)}`;
  if (a.kind === 'extend_due_date' && a.dueDate) return `${a.label}: ${formatDate(a.dueDate)}`;
  if (a.kind === 'change_date' && a.saleDate) return `${a.label}: ${a.fromDate ? `${formatDate(a.fromDate)} to ` : ''}${formatDate(a.saleDate)}`;
  if (a.kind === 'void_sale' && a.duplicateOf) return `${a.label} as a duplicate of ${reviewSaleRef(a.duplicateOf)}${a.duplicateDate ? `, ${formatDate(a.duplicateDate)}` : ''}`;
  return a.label;
}

/**
 * A flagged credit's or sale's review: what is wrong, what was advised, and the decision.
 * Give saleId instead of reviewId to show a sale's latest review read with sales access (the Sales page).
 */
export function CreditReviewDrawer({ reviewId, saleId, fromSale = false, onClose }: Readonly<{ reviewId?: string | null; saleId?: string | null; /** Opened over the sale's own panel, so it needs no link to it. */ fromSale?: boolean; onClose: () => void }>) {
  if (saleId) return <SaleReviewBody key={`sale-${saleId}`} saleId={saleId} fromSale={fromSale} onClose={onClose} />;
  if (!reviewId) return null;
  return <ReviewById key={reviewId} reviewId={reviewId} onClose={onClose} />;
}

function ReviewById({ reviewId, onClose }: Readonly<{ reviewId: string; onClose: () => void }>) {
  const { data: review, isLoading, isError } = useCreditReview(reviewId);
  return <ReviewBody review={review ?? null} isLoading={isLoading} isError={isError} onClose={onClose} />;
}

function SaleReviewBody({ saleId, fromSale, onClose }: Readonly<{ saleId: string; fromSale: boolean; onClose: () => void }>) {
  const { data, isLoading, isError } = useSaleReview(saleId);
  return <ReviewBody review={data?.review ?? null} isLoading={isLoading} isError={isError || (!!data && !data.review)} onClose={onClose} viaSale fromSale={fromSale} />;
}

function ReviewBody({ review, isLoading, isError, onClose, viaSale = false, fromSale = false }: Readonly<{ review: CreditReview | null; isLoading: boolean; isError: boolean; onClose: () => void; viaSale?: boolean; fromSale?: boolean }>) {
  const decide = useDecideCreditReview();
  const cancelById = useCancelCreditReview();
  const cancelBySale = useCancelSaleReview();
  const cancel = viaSale ? cancelBySale : cancelById;
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [other, setOther] = useState(false);
  const [noting, setNoting] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [pickDuplicate, setPickDuplicate] = useState(false);
  // A paid till sale can only be voided as a duplicate, so approving a void asks which sale it duplicates.
  const askDuplicate = review?.status === 'open' && review.canDecide && review.advised.kind === 'void_sale' && !review.advised.duplicateOf;
  const duplicates = useSaleDuplicates(review?.saleId ?? null, !!askDuplicate);
  const approve = () => {
    if (askDuplicate && duplicates.data?.required) setPickDuplicate(true);
    else if (review?.advised.kind === 'other' && !review.system) setNoting(true);
    else setConfirmApprove(true);
  };

  if (!review) {
    return (
      <EntityDrawer onClose={onClose} width="md" title={isError ? 'Review unavailable' : 'Loading review…'} loading={isLoading}>
        {isError ? <p className="text-sm text-muted-foreground">This review could not be loaded, or it is at a location you can&apos;t see.</p> : null}
      </EntityDrawer>
    );
  }

  const open = review.status === 'open';
  const isSale = review.kind === 'sale';
  const paused = isSale ? 'The sale cannot be edited or voided until then.' : 'Payments on this item are paused until then.';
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
        title={`Flagged ${isSale ? 'sale' : 'credit'}: ${review.customerName}`}
        subtitle={`${review.reasonLabel}, raised by ${review.raisedByName} on ${formatDate(review.raisedAt)}`}
        status={<StatusBadge tone={statusTone(review.status)}>{REVIEW_STATUS_LABEL[review.status]}</StatusBadge>}
        actions={open && review.canDecide ? (
          <>
            <Button size="control" disabled={!!askDuplicate && duplicates.isLoading} onClick={approve}><Check aria-hidden /> Approve</Button>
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
          isSale
            ? { label: 'Sale amount', value: fmtExact(review.saleAmount ?? 0) }
            : { label: 'Owed when flagged', value: fmtExact(review.amountOwed) },
          { label: 'Raised', value: formatDate(review.raisedAt) },
        ]}
      >
        <div className="space-y-5 text-sm">
          {review.sale && <SaleFacts saleId={review.saleId} sale={review.sale} />}
          <section className="space-y-1" aria-labelledby="review-wrong">
            <h3 id="review-wrong" className="font-semibold">What is wrong</h3>
            {review.offlineChecks.length ? (
              <>
                <p className="text-muted-foreground">A till made this sale while it was offline. The sale is recorded as made; these checks failed when it reached SalesOS.</p>
                <OfflineChecks checks={review.offlineChecks} />
              </>
            ) : (
              <p><span className="font-medium">{review.reasonLabel}.</span> {review.note}</p>
            )}
          </section>
          <section className="space-y-1" aria-labelledby="review-advised">
            <h3 id="review-advised" className="font-semibold">Advised action</h3>
            <p>{describe(review.advised)}</p>
            {open && review.sameAmountOnDate && (
              <p className="mt-2 rounded-md border border-warning/40 bg-warning/10 p-3">
                {review.customerName} already has a sale for the same amount on {formatDate(review.advised.saleDate)}. If this is the same sale entered twice, do not move it: reject the flag or approve another action.
              </p>
            )}
          </section>
          {open && !review.canDecide && (
            <p className="rounded-md border bg-muted/40 p-3 text-muted-foreground">
              {review.raisedByMe
                ? `You raised this flag, so someone else who can review flags decides it. ${paused}`
                : `Waiting for someone who can review flags. ${paused}`}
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
          {isSale ? (
            !fromSale && (
              <Link onClick={onClose} href={`/sales?sale=${encodeURIComponent(review.saleId)}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                Open the sale <ExternalLink size={14} aria-hidden />
              </Link>
            )
          ) : (
            <Link href={`/credits?customer=${encodeURIComponent(review.customerId)}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              Open {review.customerName}&apos;s credits <ExternalLink size={14} aria-hidden />
            </Link>
          )}
        </div>
      </EntityDrawer>

      {confirmApprove && (
        <ConfirmDialog
          title="Approve the advised action?"
          message={<>Sale {reviewSaleRef(review.saleId)}: this will {describe(review.advised).charAt(0).toLowerCase() + describe(review.advised).slice(1)}. It is saved in the audit trail under your name{review.system ? '' : <>, and {review.raisedByName} is told</>}.</>}
          confirmLabel="Approve"
          tone="default"
          busy={decide.isPending}
          onCancel={() => setConfirmApprove(false)}
          onConfirm={() => run({ decision: 'approve' }, () => setConfirmApprove(false))}
        />
      )}
      {other && <OtherActionForm review={review} busy={decide.isPending} onClose={() => setOther(false)} onSubmit={(action, note) => run({ decision: 'approve', action, note }, () => setOther(false))} />}
      {pickDuplicate && <OtherActionForm review={review} voidDuplicate busy={decide.isPending} onClose={() => setPickDuplicate(false)} onSubmit={(action, note) => run({ decision: 'approve', action, note }, () => setPickDuplicate(false))} />}
      {noting && <HandledForm review={review} busy={decide.isPending} onClose={() => setNoting(false)} onSubmit={(note) => run({ decision: 'approve', note }, () => setNoting(false))} />}
      {rejecting && <RejectForm review={review} busy={decide.isPending} onClose={() => setRejecting(false)} onSubmit={(note) => run({ decision: 'reject', note }, () => setRejecting(false))} />}
      {withdrawing && (
        <ConfirmDialog
          title="Withdraw this review?"
          message={isSale ? 'The flag is removed and the sale can be changed again. Nothing else changes.' : 'The flag is removed and payments on this item can go ahead again. Nothing else changes.'}
          confirmLabel="Withdraw review"
          busy={cancel.isPending}
          onCancel={() => setWithdrawing(false)}
          onConfirm={async () => {
            try {
              await cancel.mutateAsync(viaSale ? review.saleId : review.id);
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

/** Which sale it is: two flags can have the same customer and amount. */
function SaleFacts({ saleId, sale }: Readonly<{ saleId: string; sale: ReviewedSale }>) {
  const rows: [string, ReactNode][] = [
    ['Sale number', reviewSaleRef(saleId)],
    ['Sale date', <>{formatDateTime(sale.date)}{sale.movedFrom && <span className="block text-muted-foreground">Moved from {formatDateTime(sale.movedFrom)}</span>}</>],
    ['Items', sale.items || '-'],
    ['Paid', `${fmtExact(sale.paid)}${sale.paid > 0 && sale.paymentType ? `, ${sale.paymentType}` : ''}`],
    ['Location', sale.location || '-'],
    ['Recorded by', sale.recordedBy || '-'],
    ...(sale.tillRef ? [['Till reference', <span key="ref" className="break-all">{sale.tillRef}</span>] as [string, ReactNode]] : []),
  ];
  return (
    <section className="space-y-2" aria-labelledby="review-sale">
      <h3 id="review-sale" className="font-semibold">The sale</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Approve with another action, or (voidDuplicate) the advised void once the sale it duplicates is picked. */
function OtherActionForm({ review, voidDuplicate = false, busy, onClose, onSubmit }: Readonly<{ review: CreditReview; voidDuplicate?: boolean; busy: boolean; onClose: () => void; onSubmit: (action: ReviewActionInput, note: string) => void }>) {
  const kinds = voidDuplicate ? (['void_sale'] as const).slice() : actionKindsFor(review.kind);
  const [action, setAction] = useState<ReviewActionInput>({ kind: voidDuplicate || review.advised.kind === 'other' ? kinds[0] : 'other' });
  const { data: duplicates } = useSaleDuplicates(review.saleId, action.kind === 'void_sale');
  const [note, setNote] = useState('');
  return (
    <FormSheet
      title={voidDuplicate ? 'Which sale is it a duplicate of?' : 'Approve another action'}
      description={voidDuplicate ? `${reviewSaleRef(review.saleId)}, ${review.customerName}: ${review.note}` : `Instead of: ${describe(review.advised)}`}
      onClose={onClose}
      onSubmit={() => onSubmit(action, note.trim())}
      submitLabel="Approve and apply"
      submitting={busy}
      disabledReason={actionProblem(action, review.customerId) ?? duplicateProblem(action, duplicates) ?? (action.kind === 'other' && !review.system && !note.trim() ? 'Say what was done' : null)}
    >
      <ReviewActionFields idPrefix="review-other" saleId={review.saleId} label="Action to apply" value={action} onChange={setAction} currentCustomerId={review.customerId} flaggedAt={review.raisedAt} kinds={kinds} />
      <FormField label={action.kind === 'other' && !review.system ? 'What was done' : 'Note (optional)'} htmlFor="review-other-note" required={action.kind === 'other' && !review.system} hint="The person who flagged it sees this.">
        <Textarea id="review-other-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} />
      </FormField>
    </FormSheet>
  );
}

/** Approving "Other" changes nothing in SalesOS, so the reviewer says what they did about it. */
function HandledForm({ review, busy, onClose, onSubmit }: Readonly<{ review: CreditReview; busy: boolean; onClose: () => void; onSubmit: (note: string) => void }>) {
  const [note, setNote] = useState('');
  return (
    <FormSheet
      title="Nothing will change in SalesOS"
      description={`${reviewSaleRef(review.saleId)}, ${review.customerName}: ${review.note}`}
      onClose={onClose}
      onSubmit={() => onSubmit(note.trim())}
      submitLabel="Approve without changes"
      submitting={busy}
      disabledReason={note.trim() ? null : 'Say what was done'}
    >
      <p className="text-sm text-muted-foreground">
        Approving this only closes the flag. To change the {review.kind === 'sale' ? 'sale' : 'sale or credit'}, go back and use Approve another action.
      </p>
      <FormField label="What was done" htmlFor="review-handled-note" required hint={`${review.raisedByName} sees this.`}>
        <Textarea id="review-handled-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} />
      </FormField>
    </FormSheet>
  );
}

function RejectForm({ review, busy, onClose, onSubmit }: Readonly<{ review: CreditReview; busy: boolean; onClose: () => void; onSubmit: (note: string) => void }>) {
  const [note, setNote] = useState('');
  return (
    <FormSheet
      title="Reject the flag"
      description={`${reviewSaleRef(review.saleId)}, ${review.customerName}: ${review.reasonLabel}`}
      onClose={onClose}
      onSubmit={() => onSubmit(note.trim())}
      submitLabel="Reject"
      submitting={busy}
      disabledReason={note.trim() ? null : 'Say why it is rejected'}
    >
      <FormField label="Why it is rejected" htmlFor="review-reject-note" required hint={`${review.raisedByName} is told. ${review.kind === 'sale' ? 'The sale is unchanged and can be changed again.' : 'The credit is unchanged and payments can go ahead again.'}`}>
        <Textarea id="review-reject-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} />
      </FormField>
    </FormSheet>
  );
}
