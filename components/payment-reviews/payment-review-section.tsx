'use client';

import { useEffect, useState } from 'react';
import { Camera, ReceiptText } from 'lucide-react';
import { DataTable, EmptyState, FilterBar, FilterSelect, SectionErrorBoundary, StatusBadge, type Column, type FilterChip } from '@/components/app';
import { Button } from '@/components/ui/button';
import { usePaymentReviews } from '@/hooks/use-payment-reviews';
import { formatDateTime, plural } from '@/lib/format';
import {
  formatKoboExact,
  overpaidLabel,
  PAYMENT_REVIEW_FILTERS,
  splitSummary,
  type PaymentReviewFilter,
  type PaymentReviewRow,
} from '@/lib/payment-reviews';
import { reviewCheckoutStatus } from '@/lib/checkout-status';

const columns: Column<PaymentReviewRow>[] = [
  {
    id: 'sale', header: 'Sale', mobile: 'title',
    cell: (r) => (
      <span className="block min-w-0">
        <span className="font-mono text-xs">{r.saleRef}</span>
        <span className="block text-xs font-normal text-muted-foreground">{r.customerName || 'Walk-in'}{r.offline && ' · Offline'}</span>
      </span>
    ),
  },
  { id: 'date', header: 'Date', mobile: 'meta', cell: (r) => <span className="whitespace-nowrap">{formatDateTime(r.createdAt)}</span> },
  { id: 'location', header: 'Location', hideBelow: 'xl', cell: (r) => <span className="text-muted-foreground">{r.hubName || '-'}</span> },
  { id: 'cashier', header: 'Cashier', hideBelow: 'lg', cell: (r) => r.cashierName || '-' },
  {
    id: 'amount', header: 'Amount to check', align: 'right', mobile: 'value',
    cell: (r) => (
      <span className="block">
        <span className="font-semibold">{formatKoboExact(r.amountDueKobo)}</span>
        {r.otherParts.length > 0 && <span className="block text-xs font-normal text-muted-foreground">of {formatKoboExact(r.saleTotalKobo)}</span>}
        {r.overpaidKobo > 0 && (
          <span className="mt-1 flex flex-col items-end gap-0.5">
            <StatusBadge tone="warning">Overpaid</StatusBadge>
            <span className="text-xs font-normal text-muted-foreground">Sent {formatKoboExact(r.sentKobo)}, {overpaidLabel(r.overpaidKobo)}</span>
          </span>
        )}
      </span>
    ),
  },
  {
    id: 'payment', header: 'Payment', mobile: 'subtitle',
    cell: (r) => (
      <span className="block min-w-0">
        <span className="inline-flex items-center gap-1">
          {r.method || '-'}
          {r.hasPhoto && <Camera size={14} aria-label="Receipt photo sent" className="text-muted-foreground" />}
        </span>
        <span className="block truncate font-mono text-xs text-muted-foreground">{r.reference || 'No reference'}</span>
        {r.photoPending && <span className="block text-xs text-muted-foreground">Photo still on the till</span>}
        {splitSummary(r) && <span className="block whitespace-normal text-xs font-medium">{splitSummary(r)}</span>}
      </span>
    ),
  },
  {
    id: 'state', header: 'State', mobile: 'meta',
    cell: (r) => (
      <span className="inline-flex flex-col items-start gap-0.5">
        <StatusBadge tone={reviewCheckoutStatus(r.state).tone}>{reviewCheckoutStatus(r.state).label}</StatusBadge>
        {r.state === 'deciding' && <span className="text-xs text-muted-foreground">Applying the decision</span>}
        {r.submissionCount > 1 && <span className="text-xs text-muted-foreground">{plural(r.submissionCount, 'try', 'tries')}</span>}
      </span>
    ),
  },
];

/**
 * Till payments sent for review (transfer, card or other the till could not confirm), for people
 * with Review payments. Follows the page's location; open ones first, history by filter.
 */
export function PaymentReviewSection({ hubId, onOpen }: Readonly<{ hubId?: string; onOpen: (id: string) => void }>) {
  const [state, setState] = useState<PaymentReviewFilter>('open');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const list = usePaymentReviews({ state, hubId, q: query, page, limit });
  const rows = list.data?.rows;
  const meta = list.data?.meta;
  const filtered = state !== 'open' || !!search.trim();
  const chips: FilterChip[] = state !== 'open'
    ? [{ key: 'state', label: `State: ${PAYMENT_REVIEW_FILTERS.find((f) => f.value === state)?.label}`, onRemove: () => { setState('open'); setPage(1); } }]
    : [];
  const clear = () => { setState('open'); setSearch(''); setPage(1); };

  return (
    <section aria-labelledby="payment-review-heading" className="space-y-3">
      <div>
        <h2 id="payment-review-heading" className="text-base font-semibold">
          Payments to check {state === 'open' && meta ? <span className="font-normal text-muted-foreground">({meta.total})</span> : null}
        </h2>
        <p className="text-sm text-muted-foreground">Transfer, card and other payments the till could not confirm. Check the money arrived, then approve, reject or cancel.</p>
      </div>
      <FilterBar
        search={{ value: search, onChange: (v) => { setSearch(v); setPage(1); }, placeholder: 'Search sale, cashier or reference', label: 'Search payments to check' }}
        filters={(
          <FilterSelect
            ariaLabel="Payment review state"
            size="compact"
            value={state}
            onChange={(v) => { setState(v as PaymentReviewFilter); setPage(1); }}
            options={PAYMENT_REVIEW_FILTERS}
          />
        )}
        chips={chips}
        onClearAll={filtered ? clear : undefined}
        resultLabel={list.isLoading ? 'Loading payments…' : meta ? plural(meta.total, 'payment') : undefined}
      />
      <SectionErrorBoundary label="Payments to check">
        {list.isError ? (
          <p role="alert" className="rounded-xl border p-4 text-sm text-muted-foreground">
            Payments to check could not be loaded.{' '}
            <Button type="button" variant="link" size="sm" onClick={() => void list.refetch()}>Try again</Button>
          </p>
        ) : (
          <DataTable
            label="Payments to check"
            columns={columns}
            rows={rows}
            loading={list.isLoading}
            getRowId={(r) => r.id}
            onRowClick={(r) => onOpen(r.id)}
            pagination={meta ? { page: meta.page, totalPages: meta.totalPages, onPageChange: setPage, pageSize: limit, onPageSizeChange: (n) => { setLimit(n); setPage(1); }, total: meta.total } : undefined}
            empty={(
              <EmptyState
                size="compact"
                icon={<ReceiptText />}
                title={filtered ? 'No payments match' : 'No payments waiting'}
                description={filtered ? 'No till payments match this search or state.' : 'When a till sends a transfer, card or other payment for checking, it shows here.'}
                action={filtered ? <Button type="button" variant="link" onClick={clear}>Clear filters</Button> : undefined}
              />
            )}
          />
        )}
      </SectionErrorBoundary>
    </section>
  );
}
