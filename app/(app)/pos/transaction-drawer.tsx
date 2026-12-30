'use client';

import { EntityDrawer } from '@/components/app';
import { formatKoboExact } from '@/lib/payment-reviews';
import { CreditTag, OperationStatus, overpaidStateLabel, posTime, rowMethod, rowReference, type PosRow } from './pos-utils';
import { cn } from '@/lib/utils';
import { formatStockQuantity } from '@/lib/format-carton-stock';

/** One POS transaction: summary, receipt lines and payment details. */
export function TransactionDrawer({ row, hubName, tillLabel, onClose }: Readonly<{ row: PosRow; hubName: string; tillLabel: string; onClose: () => void }>) {
  const lines = row.receipt?.lines ?? [];
  const payment = row.receipt?.receiptPayment;
  const paid = row.paid_kobo;
  const extra = row.overpaid_kobo ?? 0;
  return (
    <EntityDrawer
      onClose={onClose}
      title={rowReference(row)}
      subtitle={`${hubName} · ${posTime(row.createdAt)}`}
      status={<><OperationStatus status={row.status} section="transactions" /><CreditTag row={row} /></>}
      stats={[
        { label: !row.kind || row.kind === 'sale' ? 'Sale total' : 'Amount', value: formatKoboExact(row.total_kobo) },
        ...(paid === undefined ? [] : [{ label: 'Customer paid', value: paid === null ? 'Not recorded' : formatKoboExact(paid) }]),
        { label: 'Method', value: rowMethod(row) },
        { label: 'Till', value: tillLabel },
        // Four boxes fill the row; the cashier takes the fourth when there is no amount paid to show.
        ...(paid === undefined ? [{ label: 'Cashier', value: row.cashier_name || '-' }] : []),
      ]}
    >
      <div className="space-y-6">
        <section aria-labelledby="pos-receipt-title" className="space-y-2">
          <h3 id="pos-receipt-title" className="text-sm font-semibold">Receipt</h3>
          {lines.length ? (
            <ul className="divide-y rounded-lg border">
              {lines.map((line, index) => (
                <li key={`${line.name}-${index}`} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 break-words"><span className="tabular-nums text-muted-foreground">{formatStockQuantity(line.qty)} ×</span> {line.name}</span>
                  <span className="shrink-0 font-medium tabular-nums">{formatKoboExact(line.lineTotal)}</span>
                </li>
              ))}
              <li className="flex justify-between gap-3 bg-muted/40 px-3 py-2 text-sm font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{formatKoboExact(row.total_kobo)}</span>
              </li>
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No receipt lines were recorded for this transaction.</p>
          )}
        </section>
        <section aria-labelledby="pos-payment-title" className="space-y-2">
          <h3 id="pos-payment-title" className="text-sm font-semibold">Payment</h3>
          {paid != null && (
            <dl className="divide-y rounded-lg border text-sm">
              {(row.payments ?? []).map((p, i) => <MoneyRow key={`${p.method}-${i}`} label={p.method} value={p.amount_kobo + p.overpaid_kobo} />)}
              <MoneyRow label="Customer paid" value={paid} strong />
              {extra > 0 && <MoneyRow label="Over the total" note={overpaidStateLabel(row.overpaid_state)} value={extra} />}
              {(row.credit_kobo ?? 0) > 0 && <MoneyRow label="Left on credit" value={row.credit_kobo!} />}
            </dl>
          )}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 pt-2 text-sm">
            <Detail label="Type" value={row.kind ? row.kind[0].toUpperCase() + row.kind.slice(1) : 'Sale'} />
            <Detail label="Cashier" value={row.cashier_name || '-'} />
            <Detail label="Provider" value={payment?.provider || '-'} />
            <Detail label="Checkout reference" value={payment?.checkoutReference || row.checkoutReference || '-'} />
            <Detail label="Recorded" value={posTime(row.createdAt)} />
          </dl>
          {row.review_reason && <p className="rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-sm">{row.review_reason}</p>}
        </section>
      </div>
    </EntityDrawer>
  );
}

function MoneyRow({ label, note, value, strong }: Readonly<{ label: string; note?: string; value: number; strong?: boolean }>) {
  return (
    <div className={cn('flex justify-between gap-3 px-3 py-2', strong && 'bg-muted/40 font-semibold')}>
      <dt>{label}{note && <span className="block text-xs text-muted-foreground">{note}</span>}</dt>
      <dd className="shrink-0 font-medium tabular-nums">{formatKoboExact(value)}</dd>
    </div>
  );
}

function Detail({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium break-all">{value}</dd>
    </div>
  );
}
