'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { DataTable, FormField, FormSheet, RowAction, SectionErrorBoundary, StatusBadge, type Column } from '@/components/app';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useCancelUnfinished, useUnfinishedCheckouts } from '@/hooks/use-payment-reviews';
import { formatDateTime, plural } from '@/lib/format';
import { formatKoboExact } from '@/lib/payment-reviews';
import { cancelBlocker, cancelReasonError, takenLabel, type UnfinishedRow } from '@/lib/unfinished-checkouts';
import { checkoutStatus } from '@/lib/checkout-status';

const unfinishedStatus = (r: UnfinishedRow) => checkoutStatus({
  status: r.status ?? 'awaiting', reviewState: r.reviewState, rejected: r.parts.some((p) => p.status === 'rejected'), paidKobo: r.paidKobo, dueKobo: r.dueKobo,
});

const columns: Column<UnfinishedRow>[] = [
  {
    id: 'sale', header: 'Sale', mobile: 'title',
    cell: (r) => (
      <span className="block min-w-0">
        <span className="font-mono text-xs">{r.saleRef || '-'}</span>
        <span className="block text-xs font-normal text-muted-foreground">{r.customerName || 'Walk-in'}{r.cashierName ? `, ${r.cashierName}` : ''}</span>
      </span>
    ),
  },
  { id: 'opened', header: 'Started', mobile: 'meta', cell: (r) => <span className="whitespace-nowrap">{formatDateTime(r.createdAt)}</span> },
  { id: 'location', header: 'Location', hideBelow: 'xl', cell: (r) => <span className="text-muted-foreground">{r.hubName || '-'}</span> },
  { id: 'taken', header: 'Money taken', mobile: 'subtitle', cell: (r) => takenLabel(r, formatKoboExact) },
  { id: 'left', header: 'Still to pay', align: 'right', mobile: 'value', cell: (r) => <span className="font-semibold">{formatKoboExact(r.remainingKobo)}</span> },
  {
    id: 'state', header: 'State', mobile: 'meta',
    cell: (r) => {
      const blocker = cancelBlocker(r);
      return (
        <span className="inline-flex max-w-56 flex-col items-start gap-0.5">
          <StatusBadge tone={unfinishedStatus(r).tone}>{unfinishedStatus(r).label}</StatusBadge>
          {r.cancelRequested
            ? <span className="text-xs text-muted-foreground">Being cancelled</span>
            : r.stale && <span className="text-xs font-medium text-destructive">Over 30 minutes</span>}
          {r.cancelError && <span role="alert" className="text-xs text-destructive">{r.cancelError}</span>}
          {blocker && r.moniepointLive && !r.cancelRequested && <span className="text-xs text-muted-foreground">{blocker}</span>}
        </span>
      );
    },
  },
];

/**
 * Till sales where the customer paid part (cash, say) and nobody finished them. A reviewer cancels one once
 * the customer has gone: the stock goes back and the money taken moves to Money to give back. Shown only
 * while there is one.
 */
export function UnfinishedCheckoutsSection({ hubId }: Readonly<{ hubId?: string }>) {
  const [cancelling, setCancelling] = useState<UnfinishedRow | null>(null);
  const list = useUnfinishedCheckouts(hubId);
  const data = list.data;
  if (!data && !list.isError) return null;
  if (data && !data.rows.length && !list.isError) return null;

  return (
    <section aria-labelledby="unfinished-heading" className="space-y-3">
      <div>
        <h2 id="unfinished-heading" className="text-base font-semibold">
          Unfinished checkouts {data ? <span className="font-normal text-muted-foreground">({plural(data.rows.length, 'sale')}{data.staleCount ? `, ${data.staleCount} over 30 minutes` : ''})</span> : null}
        </h2>
        <p className="text-sm text-muted-foreground">Till sales where part of the payment was taken and nothing finished them. Cancel one only once the customer has gone: the held stock goes back and the money taken moves to Money to give back.</p>
      </div>
      <SectionErrorBoundary label="Unfinished checkouts">
        {list.isError ? (
          <p role="alert" className="rounded-xl border p-4 text-sm text-muted-foreground">
            Unfinished checkouts could not be loaded.{' '}
            <Button type="button" variant="link" size="sm" onClick={() => void list.refetch()}>Try again</Button>
          </p>
        ) : (
          <DataTable
            label="Unfinished checkouts"
            columns={columns}
            rows={data?.rows}
            loading={list.isLoading}
            getRowId={(r) => r.id}
            rowActions={(r) => (cancelBlocker(r) === null
              ? <RowAction onClick={() => setCancelling(r)}>Cancel sale<span className="sr-only"> {r.saleRef}</span></RowAction>
              : null)}
          />
        )}
      </SectionErrorBoundary>
      {cancelling && <CancelUnfinishedForm row={cancelling} onClose={() => setCancelling(null)} />}
    </section>
  );
}

function CancelUnfinishedForm({ row, onClose }: Readonly<{ row: UnfinishedRow; onClose: () => void }>) {
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const cancel = useCancelUnfinished();
  const invalid = cancelReasonError(reason);
  const submit = async () => {
    setTried(true);
    if (invalid) return;
    try {
      const { message } = await cancel.mutateAsync({ id: row.id, reason });
      toast.success(message || 'Sale cancelled.');
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'The sale could not be cancelled.');
    }
  };
  return (
    <FormSheet
      title="Cancel the sale"
      description={`Sale ${row.saleRef ?? ''} for ${row.customerName || 'a walk-in customer'}`}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel="Cancel sale"
      submitting={cancel.isPending}
    >
      <p className="rounded-md border bg-muted/40 p-3 text-sm">
        No sale is recorded and the till releases the held stock. {row.paidKobo > 0
          ? <>The money taken ({takenLabel(row, formatKoboExact)}) moves to Money to give back.</>
          : <>No money was taken.</>} The till sees your reason.
      </p>
      <FormField label="Why the sale is cancelled" htmlFor="unfinished-reason" required error={tried ? invalid : null}>
        <Textarea id="unfinished-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} placeholder="For example: the customer left without paying the rest" />
      </FormField>
    </FormSheet>
  );
}
