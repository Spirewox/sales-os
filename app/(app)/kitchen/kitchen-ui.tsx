'use client';

import { useState, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { StatusBadge, type Tone } from '@/components/app';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/modal-dialog';
import { cn } from '@/lib/utils';
import { formatMoneyInput, parseMoney, paymentState, STAGE_LABELS, type KitchenJob, type KitchenStage, type KitchenStockShortfall } from '@/lib/kitchen-types';

export const btnPrimary = 'inline-flex items-center justify-center gap-1.5 rounded-md text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-4 disabled:opacity-50 disabled:pointer-events-none';
export const btnSecondary = 'inline-flex items-center justify-center gap-1.5 rounded-md text-sm font-medium border bg-card hover:bg-muted h-9 px-4 disabled:opacity-50 disabled:pointer-events-none';
export const btnGhost = 'inline-flex items-center justify-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground h-9 px-3 disabled:opacity-50';
export const btnDanger = 'inline-flex items-center justify-center gap-1.5 rounded-md text-sm font-medium border border-destructive/40 text-destructive hover:bg-destructive/10 h-9 px-4 disabled:opacity-50';
export const inputClass = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60';
export const labelClass = 'text-xs font-medium text-muted-foreground';

/** Status colour only for real state: waiting to accept (warning), ready/completed (good), cancelled (danger). */
const STAGE_TONE: Record<KitchenStage, Tone> = {
  draft: 'neutral',
  quoted: 'neutral',
  new: 'warning',
  accepted: 'neutral',
  cooking: 'neutral',
  ready: 'good',
  completed: 'good',
  declined: 'neutral',
  expired: 'neutral',
  cancelled: 'danger',
  voided: 'danger',
};

const PAYMENT_TONE: Record<string, Tone> = {
  'No total': 'neutral',
  Paid: 'good',
  'Part paid': 'warning',
  Unpaid: 'warning',
};

export const stageTone = (stage: KitchenStage): Tone => STAGE_TONE[stage];

export function StageBadge({ stage }: { stage: KitchenStage }) {
  return <StatusBadge tone={STAGE_TONE[stage]}>{STAGE_LABELS[stage]}</StatusBadge>;
}

/** Nothing is owed on a voided job (its sale and credit are voided), so it shows no payment state. */
export function PaymentBadge({ job }: { job: Pick<KitchenJob, 'total' | 'paid'> & { stage?: KitchenStage } }) {
  if (job.stage === 'voided') return null;
  const s = paymentState(job);
  return <StatusBadge tone={PAYMENT_TONE[s.label] ?? 'neutral'}>{s.label}</StatusBadge>;
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-destructive/40 bg-card p-5">
      <p className="flex items-center gap-2 text-sm text-destructive"><AlertTriangle size={16} aria-hidden /> {message}</p>
      {onRetry && <button type="button" onClick={onRetry} className="mt-2 rounded-md text-sm font-medium underline">Try again</button>}
    </div>
  );
}

export function Field({ label, htmlFor, children, hint, className }: { label: string; htmlFor?: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className={labelClass}>{label}</label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Naira input with thousand separators. */
export function MoneyInput({ id, value, onChange, placeholder = '0', disabled, className, ariaLabel }: {
  id?: string; value: number | null | undefined; onChange: (v: number) => void; placeholder?: string; disabled?: boolean; className?: string; ariaLabel?: string;
}) {
  return (
    <div className={cn('relative', className)}>
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₦</span>
      <input
        id={id}
        inputMode="decimal"
        aria-label={ariaLabel}
        className={cn(inputClass, 'pl-7 text-right tabular-nums')}
        value={formatMoneyInput(value)}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange(parseMoney(e.target.value))}
      />
    </div>
  );
}

const DECIMAL_DRAFT = /^\d*\.?\d*$/;

/**
 * A number field with an optional unit shown beside the number, never on top of it, so what is
 * typed always shows whatever the unit's length. A text field with a decimal keypad: no spin
 * arrows to nudge by accident, and it can be emptied while typing; an empty field becomes `min`
 * when it loses focus.
 */
export function NumberInput({ id, value, onChange, min = 0, disabled, className, ariaLabel, suffix, invalid }: {
  id?: string; value: number | null | undefined; onChange: (v: number) => void; min?: number;
  /** Kept for call sites; the field no longer has spin arrows. */
  step?: number;
  disabled?: boolean; className?: string; ariaLabel?: string; suffix?: string; invalid?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value == null || Number.isNaN(value) ? '' : String(value));
  return (
    <div
      className={cn(
        inputClass,
        'flex items-center gap-2 focus-within:outline-2 focus-within:outline-primary',
        invalid && 'border-warning',
        disabled && 'opacity-60',
        className,
      )}
    >
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        className="h-full min-w-0 flex-1 bg-transparent tabular-nums outline-none"
        value={shown}
        onChange={(e) => {
          const text = e.target.value.replace(/,/g, '').trim();
          if (!DECIMAL_DRAFT.test(text)) return;
          setDraft(text);
          if (text !== '' && text !== '.') onChange(Number(text));
        }}
        onBlur={() => {
          if (draft === '' || draft === '.') onChange(min);
          setDraft(null);
        }}
      />
      {suffix && <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">{suffix}</span>}
    </div>
  );
}

/**
 * A field in a repeated row (dish, item, cost line). Every control gets a full label such as
 * "Item 2 qty"; the short column label shows on the first row (and on every row when rows stack on phones).
 */
export function RowField({ index, noun, label, htmlFor, children, stacked = false, className }: {
  index: number; noun: string; label: string; htmlFor: string; children: ReactNode; stacked?: boolean; className?: string;
}) {
  const visible = index === 0 ? '' : stacked ? 'sm:sr-only' : 'sr-only';
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className={cn(labelClass, 'block', visible)}>
        <span className="sr-only">{noun} {index + 1} </span>
        {label}
      </label>
      {children}
    </div>
  );
}


/**
 * Why cooking couldn't start: each item short, with what the job needs and what the Kitchen has.
 * A dialog, not a toast, so the list stays up while the cook requests, buys or corrects stock.
 */
export function ShortfallDialog({ code, shortfall, onClose }: { code: string; shortfall: KitchenStockShortfall[]; onClose: () => void }) {
  const fmt = (n: number) => n.toLocaleString('en-NG', { maximumFractionDigits: 3 });
  return (
    <ModalDialog onClose={onClose} labelledBy="shortfall-title">
      <div className="relative z-10 w-full max-w-md rounded-xl border bg-card p-6 shadow-lg">
        <h2 id="shortfall-title" className="flex items-center gap-2 text-base font-semibold">
          <AlertTriangle size={16} className="text-warning" aria-hidden /> Not enough stock to start cooking
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{code} stays accepted and nothing was taken from stock. Request, buy or correct these items, then start cooking again.</p>
        <div className="mt-4 overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/30 text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-medium">Item</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Needed</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">On hand</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {shortfall.map((s) => (
                <tr key={s.item}>
                  <th scope="row" className="px-3 py-2 text-left font-medium">{s.item}</th>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{fmt(s.needed)} {s.unit}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{fmt(s.on_hand)} {s.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-6 flex justify-end">
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    </ModalDialog>
  );
}
