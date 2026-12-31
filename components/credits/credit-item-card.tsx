'use client';

import Link from 'next/link';
import { Archive, ArchiveRestore, CalendarClock, ChevronDown, CircleSlash, ExternalLink, Flag, Loader2, Wallet } from 'lucide-react';
import type { SaleCreditRecord } from '@/types/credits';
import { StatusBadge } from '@/components/app';
import { Button } from '@/components/ui/button';
import { canWriteOffBalance } from '@/lib/credit-status';
import { cn } from '@/lib/utils';
import { creditProductLabel, creditTone, daysLate, fmt, fmtExact, formatDate, lateLabel } from './credit-utils';

type Props = {
  credit: SaleCreditRecord;
  expanded: boolean;
  onToggle: () => void;
  canRecordPayment: boolean;
  canExtend: boolean;
  onRecordPayment: () => void;
  onExtend: () => void;
  onFlag: () => void;
  flagging?: boolean;
  /** Clears a balance under ₦1 without a payment. Shown only when the balance qualifies. */
  onWriteOff?: () => void;
  /** Can flag this item for review. */
  canFlag?: boolean;
  /** Opens the item's open review. */
  onViewReview?: () => void;
  /** Asks for this credit to be archived. */
  onArchive?: () => void;
  /** Puts an archived credit back. Only for people who review credits. */
  onRestore?: () => void;
};

const btn = 'inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5';

/** One credit item: summary row, inline Pay / Extend / Flag, and an expandable history. */
export function CreditItemCard({ credit, expanded, onToggle, canRecordPayment, canExtend, onRecordPayment, onExtend, onFlag, flagging = false, onWriteOff, canFlag = canRecordPayment, onViewReview, onArchive, onRestore }: Readonly<Props>) {
  const { archived } = credit;
  const overdue = credit.status === 'Overdue' && !archived;
  const late = overdue ? daysLate(credit.dueDate) : null;
  const paidSoFar = credit.originalAmount - credit.amountOwed;
  const rawPct = credit.originalAmount > 0 ? Math.round((paidSoFar / credit.originalAmount) * 100) : 0;
  // Never say 100% while something is still owed (₦0.10 left on ₦50,019 would round to 100%).
  const paidPct = credit.amountOwed > 0 ? Math.min(rawPct, 99) : rawPct;
  const isOpen = credit.status !== 'Clear' && credit.status !== 'Voided';
  const detailsId = `credit-${credit.id}-details`;
  // An open review pauses payments, write-offs and due-date changes until a reviewer decides.
  const underReview = !!credit.reviewId;
  const changeable = isOpen && !underReview && !archived;
  const showWriteOff = isOpen && !archived && !underReview && canRecordPayment && !!onWriteOff && canWriteOffBalance(credit.status, credit.amountOwed);

  return (
    <li className={cn('overflow-hidden rounded-xl border bg-card', overdue && 'border-destructive/40')}>
      <div className="flex items-start gap-3 p-4">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-medium">{creditProductLabel(credit)}</span>
            {archived && isOpen ? <StatusBadge tone="neutral">Archived</StatusBadge> : <StatusBadge tone={creditTone(credit.status)}>{credit.status}</StatusBadge>}
            {underReview ? <StatusBadge tone="warning"><Flag size={12} aria-hidden /> Under review</StatusBadge>
              : credit.flagged && <StatusBadge tone="warning"><Flag size={12} aria-hidden /> Flagged</StatusBadge>}
            {credit.extensionCount > 0 && (
              <StatusBadge tone="neutral">{credit.extensionCount} extension{credit.extensionCount !== 1 ? 's' : ''}</StatusBadge>
            )}
          </div>
          <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-muted-foreground">
            <span className={cn(late ? 'font-medium text-destructive' : undefined)}>
              Due {formatDate(credit.dueDate)}{late ? `, ${lateLabel(late)}` : ''}
            </span>
            <span>Sale {formatDate(credit.sale.date)}, {fmt(credit.sale.amount)}</span>
            {credit.sale.paymentMode && <span>{credit.sale.paymentMode}</span>}
            {(credit.sale.quantity != null || credit.sale.unit) && <span>{[credit.sale.quantity, credit.sale.unit].filter(Boolean).join(' ')}</span>}
          </p>
          {archived && isOpen && (
            <p className="text-xs text-muted-foreground">
              Archived {formatDate(archived.on)}{archived.byName ? ` by ${archived.byName}` : ''}{archived.reason ? `: ${archived.reason}` : ''}
            </p>
          )}
        </div>
        <div className="shrink-0 text-right">
          <p className={cn('text-base font-semibold tabular-nums', !isOpen && 'text-primary')}>{isOpen ? fmtExact(credit.amountOwed) : 'Cleared'}</p>
          {isOpen && credit.originalAmount > 0 && <p className="text-xs tabular-nums text-muted-foreground">{paidPct}% collected</p>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t px-4 py-2">
        {isOpen && underReview && <span className="text-xs text-muted-foreground">Payments paused while under review</span>}
        {isOpen && !underReview && archived && (onRestore ? (
          <Button variant="outline" onClick={onRestore} className="text-xs [&_svg]:size-3.5">
            <ArchiveRestore aria-hidden /> Restore
          </Button>
        ) : <span className="text-xs text-muted-foreground">A credit reviewer can restore it</span>)}
        {changeable && canRecordPayment && (
          <button type="button" onClick={onRecordPayment} className={cn(btn, 'border-primary/30 bg-primary/5 text-primary hover:bg-primary/10')}>
            <Wallet aria-hidden /> Pay
          </button>
        )}
        {showWriteOff && (
          <Button variant="outline" onClick={onWriteOff} className="text-xs [&_svg]:size-3.5">
            <CircleSlash aria-hidden /> Write off {fmtExact(credit.amountOwed)}
          </Button>
        )}
        {changeable && canExtend && (
          <button type="button" onClick={onExtend} className={cn(btn, 'bg-background hover:bg-muted')}>
            <CalendarClock aria-hidden /> Extend
          </button>
        )}
        {isOpen && underReview && onViewReview && (
          <Button variant="outline" onClick={onViewReview} className="text-xs [&_svg]:size-3.5">
            <Flag aria-hidden /> View review
          </Button>
        )}
        {changeable && canFlag && onArchive && !credit.flagged && (
          <button type="button" onClick={onArchive} className={cn(btn, 'bg-background hover:bg-muted')}>
            <Archive aria-hidden /> Archive
          </button>
        )}
        {changeable && canFlag && (
          <button type="button" onClick={onFlag} disabled={flagging} className={cn(btn, 'bg-background hover:bg-muted', credit.flagged && 'border-warning/50 text-warning')}>
            {flagging ? <Loader2 aria-hidden className="animate-spin" /> : <Flag aria-hidden />}
            {credit.flagged ? 'Remove flag' : 'Flag for review'}
          </button>
        )}
        <button type="button" onClick={onToggle} aria-expanded={expanded} aria-controls={detailsId} className="ml-auto inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
          {expanded ? 'Hide history' : 'History'}
          <ChevronDown size={14} aria-hidden className={cn('transition-transform', expanded && 'rotate-180')} />
        </button>
      </div>

      {expanded && (
        <div id={detailsId} className="space-y-4 border-t bg-muted/20 px-4 pt-3 pb-4">
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-md border bg-background p-2">
              <dt className="text-muted-foreground">Original credit</dt>
              <dd className="font-semibold tabular-nums">{fmt(credit.originalAmount)}</dd>
            </div>
            <div className="rounded-md border bg-background p-2">
              <dt className="text-muted-foreground">Collected</dt>
              <dd className="font-semibold tabular-nums">{fmt(paidSoFar)} ({paidPct}%)</dd>
            </div>
          </dl>

          {credit.sale.id && (
            <Link href={`/sales?sale=${encodeURIComponent(credit.sale.id)}`} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              View sale <ExternalLink size={12} aria-hidden />
            </Link>
          )}

          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Repayment history</p>
            {credit.payments.length === 0 ? (
              <p className="text-xs text-muted-foreground">No repayments yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {[...credit.payments].reverse().map((p) => (
                  <li key={p.id} className="rounded-md border bg-background p-2 text-xs">
                    <p className="font-medium tabular-nums">
                      {p.kind === 'write_off' ? `${fmtExact(p.amount)} written off` : <>{fmtExact(p.amount)}{p.method && ` via ${p.method}`}</>}
                    </p>
                    <p className="truncate tabular-nums text-muted-foreground">
                      {formatDate(p.date)}{p.recordedByName ? `, ${p.recordedByName}` : ''}, balance {fmtExact(p.balanceAfter)}
                    </p>
                    {p.note && <p className="truncate text-muted-foreground italic">{p.note}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {credit.dueDateExtensions.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Extension trail</p>
              <ul className="space-y-2">
                {[...credit.dueDateExtensions].reverse().map((ext, i) => (
                  <li key={`${ext.extendedAt}-${i}`} className="rounded-md border bg-background p-2.5 text-xs">
                    <p className="font-medium">{formatDate(ext.previousDueDate)} → {formatDate(ext.newDueDate)}</p>
                    <p className="mt-0.5 text-muted-foreground">{formatDate(ext.extendedAt)}, {ext.extendedByName}</p>
                    {ext.reason && <p className="mt-1 text-muted-foreground italic">{ext.reason}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
