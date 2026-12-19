'use client';

import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Ban, Check, Copy, ImageOff, Loader2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { ConfirmDialog, EntityDrawer, FormField, FormSheet, OverflowMenu, StatusBadge } from '@/components/app';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/modal-dialog';
import { Textarea } from '@/components/ui/textarea';
import { useDecidePaymentReview, usePaymentReview, usePaymentReviewPhoto } from '@/hooks/use-payment-reviews';
import { formatDateTime, plural } from '@/lib/format';
import {
  formatKoboExact,
  otherLiveParts,
  overpaidLabel,
  PAYMENT_PART_CHANNEL_LABEL,
  PAYMENT_PART_STATUS_LABEL,
  paymentPartTone,
  PAYMENT_REVIEW_STATE_LABEL,
  SUBMISSION_DECISION_LABEL,
  type PaymentReview,
  type PaymentSubmission,
} from '@/lib/payment-reviews';
import { reviewCheckoutStatus } from '@/lib/checkout-status';
import { cn } from '@/lib/utils';

const sectionTitle = 'text-sm font-semibold';
const notice = 'rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground';

const APPLYING: Record<string, string> = {
  approve: 'Applying the approval: the sale is being recorded.',
  reject: 'Applying the rejection: the till is being asked to send the payment again.',
  cancel: 'Cancelling the sale: the held stock is being released.',
};
/** Offline sales (offline mode phase 4): the sale is already recorded and the customer has the goods; nothing is held. */
const APPLYING_OFFLINE: Record<string, string> = {
  approve: 'Applying the approval: the sale is being marked paid.',
  reject: 'Applying the rejection: the till is being asked to collect the payment again.',
  cancel: 'Cancelling the sale: it is being voided and its stock returned.',
};

function CopyValue({ value, label }: Readonly<{ value: string; label: string }>) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <span className="min-w-0 break-all font-mono text-xs">{value}</span>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label={copied ? `${label} copied` : `Copy ${label}`}
        onClick={() => {
          void navigator.clipboard?.writeText(value).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }, () => toast.error('Could not copy. Select the text and copy it instead.'));
        }}
      >
        {copied ? <Check aria-hidden className="text-primary" /> : <Copy aria-hidden />}
      </Button>
    </span>
  );
}

function Row({ label, children }: Readonly<{ label: string; children: React.ReactNode }>) {
  return (
    <div className="flex min-h-8 items-start justify-between gap-3 py-1">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 items-center justify-end gap-1 text-right text-sm font-medium">{children}</dd>
    </div>
  );
}

/** The receipt photo, loaded through the API with the session. Opens larger, with zoom, on press. */
function ReceiptPhoto({ reviewId, submission, compact = false }: Readonly<{ reviewId: string; submission: PaymentSubmission; compact?: boolean }>) {
  const [open, setOpen] = useState(false);
  const photo = usePaymentReviewPhoto(reviewId, submission.hasPhoto ? submission.id : null);
  if (!submission.hasPhoto) return null;
  const alt = `Receipt photo sent ${submission.submittedAt ? formatDateTime(submission.submittedAt) : ''}`.trim();
  if (photo.isError) {
    return (
      <div className={cn(notice, 'flex items-center gap-2')}>
        <ImageOff size={16} aria-hidden />
        <span className="flex-1">The receipt photo could not be loaded.</span>
        <Button type="button" size="sm" variant="outline" onClick={() => void photo.refetch()}>Try again</Button>
      </div>
    );
  }
  if (!photo.url) {
    return <div role="status" aria-label="Loading receipt photo" className={cn('animate-pulse rounded-md bg-muted', compact ? 'h-24 w-20' : 'h-48 w-full')} />;
  }
  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className={cn('relative overflow-hidden', compact ? 'h-24 w-20' : 'h-48 w-full')}
        aria-label="Open the receipt photo larger"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- an object URL from an authenticated request */}
        <img src={photo.url} alt={alt} className="h-full w-full object-contain" />
        <span className="absolute right-1.5 bottom-1.5 inline-flex size-7 items-center justify-center rounded-md bg-background/90 text-foreground shadow-sm">
          <ZoomIn size={14} aria-hidden />
        </span>
      </Button>
      {open && <PhotoViewer url={photo.url} alt={alt} onClose={() => setOpen(false)} />}
    </>
  );
}

function PhotoViewer({ url, alt, onClose }: Readonly<{ url: string; alt: string; onClose: () => void }>) {
  const [zoomed, setZoomed] = useState(false);
  const headingId = useId();
  return (
    <ModalDialog onClose={onClose} labelledBy={headingId}>
      <div className="relative flex h-full w-full max-w-4xl flex-col overflow-hidden rounded-xl border bg-background shadow-xl">
        <div className="flex items-center gap-2 border-b px-4 py-2">
          <h2 id={headingId} className="flex-1 text-sm font-semibold">Receipt photo</h2>
          <Button type="button" size="sm" variant="outline" onClick={() => setZoomed((z) => !z)}>
            {zoomed ? <ZoomOut aria-hidden /> : <ZoomIn aria-hidden />} {zoomed ? 'Fit to screen' : 'Zoom in'}
          </Button>
          <Button type="button" size="icon-sm" variant="ghost" aria-label="Close" onClick={onClose}><X aria-hidden /></Button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto bg-muted/40">
          {/* eslint-disable-next-line @next/next/no-img-element -- an object URL from an authenticated request */}
          <img
            src={url}
            alt={alt}
            className={cn('mx-auto block', zoomed ? 'max-w-none' : 'h-full w-full object-contain')}
            style={zoomed ? { width: '200%' } : undefined}
          />
        </div>
      </div>
    </ModalDialog>
  );
}

function SubmissionDetails({ review, submission }: Readonly<{ review: PaymentReview; submission: PaymentSubmission }>) {
  return (
    <div className="space-y-3">
      <dl className="divide-y">
        <Row label="Method">{submission.method ?? '-'}</Row>
        <Row label="Amount"><span className="tabular-nums">{formatKoboExact(submission.amountKobo)}</span></Row>
        {submission.overpaidKobo > 0 && (
          <Row label="Customer sent">
            <span className="flex flex-col items-end gap-1">
              <span className="inline-flex flex-wrap items-center justify-end gap-2">
                <span className="tabular-nums">{formatKoboExact(submission.amountKobo + submission.overpaidKobo)}</span>
                <StatusBadge tone="warning">Overpaid</StatusBadge>
              </span>
              <span className="text-xs font-normal text-muted-foreground">
                Only {formatKoboExact(submission.amountKobo)} counts towards the sale. Once approved, the {formatKoboExact(submission.overpaidKobo)} extra is listed on money to give back.
              </span>
            </span>
          </Row>
        )}
        <Row label="Reference">{submission.reference ? <CopyValue value={submission.reference} label="reference" /> : <span className="text-muted-foreground">None given</span>}</Row>
        {submission.note && <Row label="Cashier's note"><span className="font-normal">{submission.note}</span></Row>}
        <Row label="Sent by">{submission.submittedByName ?? '-'}{submission.submittedByMe ? ' (you)' : ''}</Row>
        {submission.offline && <Row label="Taken offline">{formatDateTime(submission.recordedAt)}</Row>}
        <Row label={submission.offline ? 'Reached SalesOS' : 'Sent'}>{formatDateTime(submission.submittedAt)}</Row>
      </dl>
      {submission.hasPhoto
        ? <ReceiptPhoto reviewId={review.id} submission={submission} />
        : <p className="text-sm text-muted-foreground">{submission.photoPending ? 'The till took a receipt photo. It shows here once the till has sent it.' : 'No receipt photo was sent.'}</p>}
    </div>
  );
}

/**
 * One till payment sent for review: what the till sent (method, amount, reference, receipt photo),
 * earlier rejected tries, the cart and the Moniepoint requests, with Approve, Reject and Cancel sale.
 */
export function PaymentReviewDrawer({ reviewId, onClose }: Readonly<{ reviewId: string | null; onClose: () => void }>) {
  if (!reviewId) return null;
  return <PaymentReviewBody key={reviewId} reviewId={reviewId} onClose={onClose} />;
}

function PaymentReviewBody({ reviewId, onClose }: Readonly<{ reviewId: string; onClose: () => void }>) {
  const { data: review, isLoading, isError } = usePaymentReview(reviewId);
  const decide = useDecidePaymentReview();
  const [approving, setApproving] = useState(false);
  const [form, setForm] = useState<'reject' | 'cancel' | null>(null);
  // Split payments: more than one part can wait for a decision; the reviewer picks which one to check.
  const [chosenId, setChosenId] = useState<string | null>(null);

  if (!review) {
    return (
      <EntityDrawer onClose={onClose} title={isError ? 'Payment review unavailable' : 'Loading payment review…'} loading={isLoading}>
        {isError ? <p className="text-sm text-muted-foreground">This payment review could not be loaded, or it is at a location you can&apos;t see.</p> : null}
      </EntityDrawer>
    );
  }

  const openOnes = review.submissions.filter((s) => review.openSubmissionIds.includes(s.id) && !s.decision);
  const open = openOnes.find((s) => s.id === chosenId) ?? openOnes.find((s) => s.id === review.openSubmissionId) ?? openOnes[0] ?? null;
  const latest = review.submissions.at(-1) ?? null;
  const shown = open ?? latest;
  const earlier = review.submissions.filter((s) => s !== shown).reverse();
  const canAct = !!open && open.canDecide;
  const split = review.parts.length > 1;
  const others = otherLiveParts(review, shown?.id ?? null);

  const run = async (action: 'approve' | 'reject' | 'cancel', reason: string | undefined, done: () => void) => {
    if (!open) return;
    try {
      const { message } = await decide.mutateAsync({ id: review.id, action, submissionId: open.id, reason });
      toast.success(message || 'Decision saved.');
      done();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save the decision.');
      done();
    }
  };

  return (
    <>
      <EntityDrawer
        onClose={onClose}
        width="lg"
        title={`Sale ${review.saleRef}`}
        subtitle={[review.offline ? 'Offline' : null, review.hubName, review.cashierName ? `Cashier ${review.cashierName}` : null, review.createdAt ? formatDateTime(review.createdAt) : null].filter(Boolean).join(' · ')}
        status={(
          <StatusBadge tone={reviewCheckoutStatus(review.state).tone}>
            {review.state === 'deciding' && <Loader2 aria-hidden className="size-3 animate-spin motion-reduce:animate-none" />}
            {review.state === 'deciding' ? PAYMENT_REVIEW_STATE_LABEL.deciding : reviewCheckoutStatus(review.state).label}
          </StatusBadge>
        )}
        actions={canAct ? (
          <>
            <Button size="control" onClick={() => setApproving(true)}><Check aria-hidden /> Approve</Button>
            <Button size="control" variant="outline" onClick={() => setForm('reject')}><X aria-hidden /> Reject</Button>
          </>
        ) : undefined}
        overflow={canAct ? (
          <OverflowMenu
            size="sm"
            label={`More actions for sale ${review.saleRef}`}
            items={[{ label: 'Cancel sale', icon: <Ban />, destructive: true, onSelect: () => setForm('cancel') }]}
          />
        ) : undefined}
        stats={[
          split
            ? { label: 'This part', value: formatKoboExact(shown?.amountKobo ?? review.amountDueKobo) }
            : { label: 'Amount due', value: formatKoboExact(review.amountDueKobo) },
          ...(split ? [{ label: 'Sale total', value: formatKoboExact(review.totalKobo) }] : []),
          { label: 'Method', value: review.method ?? '-' },
          { label: 'Customer', value: review.customerName ?? 'Walk-in' },
          // A split sale lists every submission under Payment parts and Other submissions.
          ...(split ? [] : [{ label: 'Submissions', value: plural(review.submissionCount, 'try', 'tries') }]),
        ]}
      >
        <div className="space-y-6 text-sm">
          <section className="space-y-1" aria-labelledby="pr-reason">
            <h3 id="pr-reason" className={sectionTitle}>Why it is here</h3>
            <p>
              <span className="font-medium">Payment reconciliation.</span>{' '}
              {review.offline
                ? <>The till took this {review.method ? review.method.toLowerCase() : ''} payment while it was offline{review.recordedAt ? ` on ${formatDateTime(review.recordedAt)}` : ''}, without any network check. The customer has the goods and the sale is recorded.</>
                : <>The till could not confirm this {review.method ? review.method.toLowerCase() : ''} payment itself. The customer has the goods and the stock is held.</>}
              {' '}Check that the money arrived, then approve, reject or cancel the sale.
            </p>
            {split && (
              <p className="text-muted-foreground">
                The customer paid this sale in parts. Only the part below is for you to check: approving it does not approve the other parts, and rejecting it sends back only this part.
              </p>
            )}
          </section>

          {review.state === 'deciding' && (
            <p role="status" className={cn(notice, 'flex items-center gap-2')}>
              <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
              {(review.pendingAction && (review.offline ? APPLYING_OFFLINE : APPLYING)[review.pendingAction]) || 'Applying…'}
            </p>
          )}
          {review.error && review.state === 'waiting' && (
            <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              The last decision could not be applied: {review.error}
            </p>
          )}
          {review.state === 'waiting' && !review.canDecide && (
            <p className={notice}>
              {review.cannotDecideReason === 'own_submission'
                ? 'You sent this payment for review, so someone else who can review payments decides it.'
                : 'Waiting for someone who can review payments.'}
            </p>
          )}
          {review.state === 'rejected' && <p className={notice}>{review.offline
            ? 'Rejected and sent back to the till. The customer already has the goods, and the sale stays unpaid until the cashier collects the payment again or the sale is cancelled.'
            : 'Rejected and sent back to the till. The stock stays held until the till sends the payment again or the sale is cancelled.'}</p>}

          {openOnes.length > 1 && (
            <section className="space-y-2" aria-labelledby="pr-choose">
              <h3 id="pr-choose" className={sectionTitle}>Parts to check ({openOnes.length})</h3>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Choose the part to check">
                {openOnes.map((s) => (
                  <Button key={s.id} type="button" size="sm" variant={s === open ? 'default' : 'outline'} aria-pressed={s === open} onClick={() => setChosenId(s.id)}>
                    {s.method ?? 'Payment'} {formatKoboExact(s.amountKobo + s.overpaidKobo)}{s.overpaidKobo > 0 ? ', overpaid' : ''}
                  </Button>
                ))}
              </div>
            </section>
          )}

          {split && <SalePaymentParts review={review} currentId={shown?.id ?? null} />}

          {shown && (
            <section className="space-y-2" aria-labelledby="pr-current">
              <h3 id="pr-current" className={sectionTitle}>{open ? (split ? 'Part to check' : 'Payment to check') : 'Latest submission'}</h3>
              {!open && shown.decision && <DecisionLine submission={shown} />}
              <SubmissionDetails review={review} submission={shown} />
            </section>
          )}

          {earlier.length > 0 && (
            <section className="space-y-3" aria-labelledby="pr-earlier">
              <h3 id="pr-earlier" className={sectionTitle}>{split ? 'Other submissions' : 'Earlier submissions'} ({earlier.length})</h3>
              <ul className="space-y-3">
                {earlier.map((s) => (
                  <li key={s.id} className="space-y-2 rounded-lg border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{s.method ?? '-'}, {formatKoboExact(s.amountKobo)}{s.overpaidKobo > 0 ? ` (${overpaidLabel(s.overpaidKobo)})` : ''}</span>
                      {s.decision && <StatusBadge tone={s.decision === 'approved' ? 'good' : s.decision === 'cancelled' ? 'danger' : 'neutral'}>{SUBMISSION_DECISION_LABEL[s.decision]}</StatusBadge>}
                    </div>
                    <DecisionLine submission={s} />
                    <div className="flex items-start gap-3">
                      <ReceiptPhoto reviewId={review.id} submission={s} compact />
                      <dl className="min-w-0 flex-1 divide-y">
                        <Row label="Reference">{s.reference ? <CopyValue value={s.reference} label="reference" /> : <span className="text-muted-foreground">None</span>}</Row>
                        <Row label="Sent">{formatDateTime(s.submittedAt)}{s.submittedByName ? `, ${s.submittedByName}` : ''}</Row>
                      </dl>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="space-y-2" aria-labelledby="pr-cart">
            <h3 id="pr-cart" className={sectionTitle}>Cart</h3>
            {review.lines.length ? (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 text-left font-medium">Item</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Qty</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Price</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {review.lines.map((l, i) => (
                      <tr key={`${l.name}-${i}`}>
                        <td className="px-3 py-2">{l.name}</td>
                        <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{l.qty.toLocaleString('en-NG')}{l.unit ? ` ${l.unit}` : ''}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatKoboExact(l.unitPriceKobo)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatKoboExact(l.lineTotalKobo)}
                          {l.discountKobo > 0 && <span className="block text-xs text-muted-foreground">{formatKoboExact(l.discountKobo)} off</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t">
                    <tr>
                      <th scope="row" colSpan={3} className="px-3 py-2 text-left font-medium">Sale total</th>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatKoboExact(review.totalKobo)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : <p className="text-muted-foreground">The cart lines are not available for this sale.</p>}
          </section>

          <section className="space-y-2" aria-labelledby="pr-attempts">
            <h3 id="pr-attempts" className={sectionTitle}>Moniepoint requests</h3>
            {review.attempts.length ? (
              <ul className="divide-y rounded-lg border">
                {review.attempts.map((a) => (
                  <li key={a.id} className="space-y-1 px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium capitalize">{a.provider ?? 'Provider'}{a.method ? `, ${a.method}` : ''}</span>
                      <span className="inline-flex items-center gap-2">
                        <span className="tabular-nums">{formatKoboExact(a.amountKobo)}</span>
                        <StatusBadge tone={a.status === 'paid' ? 'good' : a.status === 'failed' ? 'neutral' : 'warning'}>{a.status ? a.status.charAt(0).toUpperCase() + a.status.slice(1) : 'Unknown'}</StatusBadge>
                      </span>
                    </div>
                    <dl className="text-xs text-muted-foreground">
                      {a.merchantReference && <div className="flex items-center gap-1"><dt>Reference:</dt><dd><CopyValue value={a.merchantReference} label="Moniepoint reference" /></dd></div>}
                      {a.providerReference && <div className="flex items-center gap-1"><dt>Provider reference:</dt><dd className="font-mono">{a.providerReference}</dd></div>}
                      <div className="flex gap-1"><dt>Sent:</dt><dd>{formatDateTime(a.createdAt)}{a.terminalSerial ? `, terminal ${a.terminalSerial}` : ''}</dd></div>
                    </dl>
                  </li>
                ))}
              </ul>
            ) : <p className="text-muted-foreground">No Moniepoint request was sent for this sale.</p>}
          </section>
        </div>
      </EntityDrawer>

      {approving && open && (
        <ConfirmDialog
          title="Approve this payment?"
          message={split
            ? <>Only approve once you have seen {formatKoboExact(open.amountKobo + open.overpaidKobo)} arrive{open.reference ? <> with reference <span className="font-mono">{open.reference}</span></> : null}. This part counts as {formatKoboExact(open.amountKobo)} paid{open.overpaidKobo > 0 ? <>, and the {formatKoboExact(open.overpaidKobo)} overpaid goes on money to give back</> : null}. {review.offline ? <>The customer already has the goods; the sale is marked paid once all {formatKoboExact(review.dueKobo)} is in</> : <>The sale is recorded once all {formatKoboExact(review.dueKobo)} is in</>}{others.length ? <>; the other parts are {others.map((p) => `${p.method ?? 'payment'} ${formatKoboExact(p.amountKobo)}`).join(', ')}</> : null}.</>
            : <>Only approve once you have seen {formatKoboExact(open.amountKobo + open.overpaidKobo)} arrive{open.reference ? <> with reference <span className="font-mono">{open.reference}</span></> : null}. {review.offline ? 'The customer already has the goods. The sale is marked paid and the till is told the payment is confirmed.' : 'The sale is recorded, the held stock is used, and the till is told the payment is confirmed.'}{open.overpaidKobo > 0 ? <> The {formatKoboExact(open.overpaidKobo)} overpaid goes on money to give back.</> : null}</>}
          confirmLabel="Approve"
          tone="default"
          busy={decide.isPending}
          onCancel={() => setApproving(false)}
          onConfirm={() => run('approve', undefined, () => setApproving(false))}
        />
      )}
      {form && open && (
        <ReasonForm
          kind={form}
          review={review}
          submission={open}
          split={split}
          busy={decide.isPending}
          onClose={() => setForm(null)}
          onSubmit={(reason) => run(form, reason, () => setForm(null))}
        />
      )}
    </>
  );
}

function DecisionLine({ submission: s }: Readonly<{ submission: PaymentSubmission }>) {
  if (!s.decision) return null;
  return (
    <p className="text-muted-foreground">
      {SUBMISSION_DECISION_LABEL[s.decision]}{s.decidedByName ? ` by ${s.decidedByName}` : ''}{s.decidedAt ? ` on ${formatDateTime(s.decidedAt)}` : ''}
      {s.decisionReason ? <>: <span className="text-foreground">{s.decisionReason}</span></> : '.'}
    </p>
  );
}

function ReasonForm({ kind, review, submission, split, busy, onClose, onSubmit }: Readonly<{ kind: 'reject' | 'cancel'; review: PaymentReview; submission: PaymentSubmission; split: boolean; busy: boolean; onClose: () => void; onSubmit: (reason: string) => void }>) {
  const [reason, setReason] = useState('');
  const reject = kind === 'reject';
  return (
    <FormSheet
      title={reject ? 'Reject the payment' : 'Cancel the sale'}
      description={split
        ? `Sale ${review.saleRef}, this part ${formatKoboExact(submission.amountKobo)}${submission.method ? ` by ${submission.method.toLowerCase()}` : ''} of ${formatKoboExact(review.totalKobo)}`
        : `Sale ${review.saleRef}, ${formatKoboExact(review.amountDueKobo)}${review.method ? ` by ${review.method.toLowerCase()}` : ''}`}
      onClose={onClose}
      onSubmit={() => onSubmit(reason.trim())}
      submitLabel={reject ? 'Reject payment' : 'Cancel sale'}
      submitting={busy}
      disabledReason={reason.trim() ? null : reject ? 'Say why it is rejected' : 'Say why the sale is cancelled'}
    >
      <p className="rounded-md border bg-muted/40 p-3 text-sm">
        {reject && review.offline
          ? (split
            ? 'Only this part goes back to the till. The customer already has the goods, money already taken still counts, and the cashier collects this part again. The cashier sees your reason.'
            : 'The customer already has the goods. The sale stays unpaid and the cashier collects this payment again. The cashier sees your reason.')
          : reject
          ? (split
            ? 'Only this part goes back to the till. Money already taken still counts, the stock stays held, and the cashier collects this part again. The cashier sees your reason.'
            : 'The stock stays held and the till is asked to send the payment again. The cashier sees your reason.')
          : review.offline
            ? `The customer already has the goods. Cancelling voids the sale and returns its stock.${review.paidKobo > 0 ? ` ${formatKoboExact(review.paidKobo)} already taken is listed under Money to give back until someone returns it.` : ' Record the goods the customer took as a loss separately.'} The cashier sees your reason.`
          : (review.paidKobo > 0
            ? `This releases the held stock and no sale is recorded. ${formatKoboExact(review.paidKobo)} already taken is listed under Money to give back until someone returns it. The cashier sees your reason.`
            : 'This releases the held stock and no sale is recorded. The customer already took the goods, so record that loss separately. The cashier sees your reason.')}
      </p>
      <FormField label={reject ? 'Why it is rejected' : 'Why the sale is cancelled'} htmlFor="payment-review-reason" required>
        <Textarea id="payment-review-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} />
      </FormField>
    </FormSheet>
  );
}

/** Split payments: every part of the sale's payment, with what is paid and what is still to pay. */
function SalePaymentParts({ review, currentId }: Readonly<{ review: PaymentReview; currentId: string | null }>) {
  return (
    <section className="space-y-2" aria-labelledby="pr-parts">
      <h3 id="pr-parts" className={sectionTitle}>Payment parts</h3>
      <ul className="divide-y rounded-lg border">
        {review.parts.map((p) => (
          <li key={p.id} className={cn('flex flex-wrap items-center justify-between gap-2 px-3 py-2', p.submissionId && p.submissionId === currentId && 'bg-muted/40')}>
            <span className="min-w-0">
              <span className="font-medium">{p.method ?? 'Payment'}</span>
              {p.submissionId && p.submissionId === currentId && <span className="text-muted-foreground"> (this part)</span>}
              <span className="block text-xs text-muted-foreground">
                {[p.channel ? PAYMENT_PART_CHANNEL_LABEL[p.channel] : null, p.reference, p.confirmedByName ? `confirmed by ${p.confirmedByName}` : null, overpaidLabel(p.overpaidKobo)].filter(Boolean).join(', ')}
              </span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="tabular-nums">{formatKoboExact(p.amountKobo)}</span>
              {p.status && <StatusBadge tone={paymentPartTone(p.status)}>{PAYMENT_PART_STATUS_LABEL[p.status]}</StatusBadge>}
            </span>
          </li>
        ))}
      </ul>
      <dl className="divide-y">
        <Row label="Sale total"><span className="tabular-nums">{formatKoboExact(review.totalKobo)}</span></Row>
        {review.dueKobo !== review.totalKobo && <Row label="To pay now"><span className="tabular-nums">{formatKoboExact(review.dueKobo)}</span></Row>}
        <Row label="Paid"><span className="tabular-nums">{formatKoboExact(review.paidKobo)}</span></Row>
        <Row label="Waiting"><span className="tabular-nums">{formatKoboExact(review.heldKobo)}</span></Row>
        <Row label="Still to pay"><span className="tabular-nums">{formatKoboExact(review.remainingKobo)}</span></Row>
      </dl>
    </section>
  );
}
