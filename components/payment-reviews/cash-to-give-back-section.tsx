'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { HandCoins } from 'lucide-react';
import { DataTable, EmptyState, FilterBar, FilterSelect, FormField, FormSheet, RowAction, SectionErrorBoundary, StatusBadge, type Column, type FilterChip } from '@/components/app';
import type { GiveBackState } from '@/lib/cash-to-give-back';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useCashToGiveBack, useMarkGivenBack } from '@/hooks/use-payment-reviews';
import { formatDateTime, plural } from '@/lib/format';
import { formatKoboExact } from '@/lib/payment-reviews';
import { GIVE_BACK_FILTERS, GIVE_BACK_STATE_LABEL, giveBackPartsLabel, giveBackWhy, type GiveBackFilter, type GiveBackRow } from '@/lib/cash-to-give-back';

const STATE_TONE: Record<GiveBackState, 'warning' | 'good' | 'neutral'> = { open: 'warning', given_back: 'good', kept: 'neutral' };

const columns: Column<GiveBackRow>[] = [
  {
    id: 'sale', header: 'Sale', mobile: 'title',
    cell: (r) => (
      <span className="block min-w-0">
        <span className="font-mono text-xs">{r.saleRef || '-'}</span>
        <span className="block text-xs font-normal text-muted-foreground">{r.customerName || 'Walk-in'}</span>
      </span>
    ),
  },
  { id: 'date', header: 'Listed', mobile: 'meta', cell: (r) => <span className="whitespace-nowrap">{formatDateTime(r.createdAt)}</span> },
  { id: 'location', header: 'Location', hideBelow: 'xl', cell: (r) => <span className="text-muted-foreground">{r.hubName || '-'}</span> },
  {
    id: 'taken', header: 'Money taken', mobile: 'subtitle',
    cell: (r) => (r.origin === 'overpaid' ? (
      <span className="flex flex-col items-start gap-0.5">
        <StatusBadge tone="warning">Overpaid</StatusBadge>
        <span>{giveBackPartsLabel(r.parts, formatKoboExact)} extra</span>
      </span>
    ) : giveBackPartsLabel(r.parts, formatKoboExact)),
  },
  {
    // A cancelled sale, or a transfer/card a little over what was owed (crm-pos-be specs/pos-overpayment.md).
    id: 'reason', header: 'Why', hideBelow: 'xl', className: 'max-w-xs',
    cell: (r) => (
      <span className="line-clamp-2">{giveBackWhy(r, formatKoboExact)}</span>
    ),
  },
  { id: 'amount', header: 'To give back', align: 'right', mobile: 'value', cell: (r) => <span className="font-semibold">{formatKoboExact(r.amountKobo)}</span> },
  {
    id: 'state', header: 'State', mobile: 'meta',
    cell: (r) => (
      <span className="inline-flex flex-col items-start gap-0.5">
        <StatusBadge tone={STATE_TONE[r.state]}>{GIVE_BACK_STATE_LABEL[r.state]}</StatusBadge>
        {r.state !== 'open' && r.givenBackByName && <span className="text-xs text-muted-foreground">by {r.givenBackByName}</span>}
      </span>
    ),
  },
];

/**
 * Till sales a reviewer cancelled after part of the payment was taken: the money is owed back to the
 * customer. Shown only while something is owed, or once someone looks at the history.
 */
export function CashToGiveBackSection({ hubId }: Readonly<{ hubId?: string }>) {
  const [state, setState] = useState<GiveBackFilter>('open');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [marking, setMarking] = useState<GiveBackRow | null>(null);
  const list = useCashToGiveBack({ state, hubId, page, limit });
  const data = list.data;
  if (!data && !list.isError) return null;
  if (state === 'open' && data && data.open.count === 0 && !list.isError) return null;
  const chips: FilterChip[] = state !== 'open'
    ? [{ key: 'state', label: `State: ${GIVE_BACK_FILTERS.find((f) => f.value === state)?.label}`, onRemove: () => { setState('open'); setPage(1); } }]
    : [];

  return (
    <section aria-labelledby="give-back-heading" className="space-y-3">
      <div>
        <h2 id="give-back-heading" className="text-base font-semibold">
          Money to give back {data ? <span className="font-normal text-muted-foreground">({data.open.count}, {formatKoboExact(data.open.amountKobo)})</span> : null}
        </h2>
        <p className="text-sm text-muted-foreground">Till sales cancelled after part of the payment was taken, and payments where a customer paid a little too much. Return the money the way it was paid, then mark it given back. An overpayment can instead be kept for the customer.</p>
      </div>
      <FilterBar
        filters={(
          <FilterSelect
            ariaLabel="Money to give back state"
            size="compact"
            value={state}
            onChange={(v) => { setState(v as GiveBackFilter); setPage(1); }}
            options={GIVE_BACK_FILTERS}
          />
        )}
        chips={chips}
        onClearAll={state !== 'open' ? () => { setState('open'); setPage(1); } : undefined}
        resultLabel={data ? plural(data.meta.total, 'sale') : undefined}
      />
      <SectionErrorBoundary label="Money to give back">
        {list.isError ? (
          <p role="alert" className="rounded-xl border p-4 text-sm text-muted-foreground">
            Money to give back could not be loaded.{' '}
            <Button type="button" variant="link" size="sm" onClick={() => void list.refetch()}>Try again</Button>
          </p>
        ) : (
          <DataTable
            label="Money to give back"
            columns={columns}
            rows={data?.rows}
            loading={list.isLoading}
            getRowId={(r) => r.id}
            rowActions={(r) => (data?.canMark && r.state === 'open'
              ? <RowAction onClick={() => setMarking(r)}>{r.canKeep ? 'Give back or keep' : 'Mark given back'}<span className="sr-only"> for sale {r.saleRef}</span></RowAction>
              : null)}
            pagination={data ? { page: data.meta.page, totalPages: data.meta.totalPages, onPageChange: setPage, pageSize: limit, onPageSizeChange: (n) => { setLimit(n); setPage(1); }, total: data.meta.total } : undefined}
            empty={(
              <EmptyState
                size="compact"
                icon={<HandCoins />}
                title="No money to give back"
                description="No cancelled till sales or overpayments match this state."
                action={state !== 'open' ? <Button type="button" variant="link" onClick={() => { setState('open'); setPage(1); }}>Clear filters</Button> : undefined}
              />
            )}
          />
        )}
      </SectionErrorBoundary>
      {marking && <MarkGivenBackForm row={marking} onClose={() => setMarking(null)} />}
    </section>
  );
}

const OUTCOMES = [
  { value: 'given_back', label: 'Given back to the customer' },
  { value: 'kept', label: 'Kept for the customer' },
];

function MarkGivenBackForm({ row, onClose }: Readonly<{ row: GiveBackRow; onClose: () => void }>) {
  const [note, setNote] = useState('');
  // An overpayment by a known customer may be kept for them: a record only, nothing is spent or taken off a debt.
  const [outcome, setOutcome] = useState<'given_back' | 'kept'>('given_back');
  const kept = row.canKeep && outcome === 'kept';
  const mark = useMarkGivenBack();
  const submit = async () => {
    try {
      const { message } = await mark.mutateAsync({ id: row.id, note: note.trim(), outcome: kept ? 'kept' : 'given_back' });
      toast.success(message || 'Marked as given back.');
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not mark it as given back.');
    }
  };
  return (
    <FormSheet
      title={row.canKeep ? 'Give back or keep the overpayment' : 'Mark money given back'}
      description={`Sale ${row.saleRef ?? ''}, ${formatKoboExact(row.amountKobo)} to ${row.customerName || 'the customer'}`}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={kept ? 'Mark kept' : 'Mark given back'}
      submitting={mark.isPending}
    >
      <p className="rounded-md border bg-muted/40 p-3 text-sm">
        {row.origin === 'overpaid'
          ? <>{giveBackWhy(row, formatKoboExact)}. </>
          : <>It was taken as {giveBackPartsLabel(row.parts, formatKoboExact)}. </>}
        {kept
          ? 'Keeping it is a record only: it is not taken off what the customer owes or spent at the till automatically.'
          : 'Only mark it once the customer has the money.'}
      </p>
      {row.canKeep && (
        <FormField label="What happened to it" htmlFor="give-back-outcome">
          <FilterSelect id="give-back-outcome" value={outcome} onChange={(v) => setOutcome(v as 'given_back' | 'kept')} options={OUTCOMES} />
        </FormField>
      )}
      <FormField label={kept ? 'Note' : 'How it was given back'} htmlFor="give-back-note">
        <Textarea id="give-back-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500}
          placeholder={kept ? 'For example: the customer asked us to keep it towards the next order' : "For example: cash from the drawer, or a transfer to the customer's account"} />
      </FormField>
    </FormSheet>
  );
}
