'use client';

import { PackageCheck } from 'lucide-react';
import { useProductProposals } from '@/hooks/use-proposals';
import { useUrlState } from '@/hooks/use-url-state';
import { formatDate, formatMoney, plural } from '@/lib/format';
import { PROPOSAL_STATUS_LABEL, proposalTone, type ProductProposal, type ProposalStatus } from '@/lib/product-proposals';
import { supplierTermsLabel } from '@/lib/partner-suppliers';
import type { Supplier } from '@/types';
import { FilterSelect } from '@/components/filter-select';
import { DataTable, EmptyState, FilterBar, SectionErrorBoundary, StatusBadge, type Column, type FilterChip } from '@/components/app';
import { perUnit } from '@/components/product-proposal-parts';
import { Button } from '@/components/ui/button';
import { ProposalDrawer } from './proposal-drawer';

const STATUSES: ProposalStatus[] = ['waiting', 'changes', 'accepted', 'rejected', 'withdrawn'];

/** Products suppliers have offered. Opens on the ones waiting for us, longest wait first. `?proposal=<id>` opens one. */
export function ProductReviews({ suppliers }: Readonly<{ suppliers: Supplier[] }>) {
  const { data, isPending, error, refetch } = useProductProposals();
  const { get, set } = useUrlState();
  const all = data ?? [];
  const rawStatus = get('review_status');
  const status = rawStatus === 'all' || STATUSES.includes(rawStatus as ProposalStatus) ? (rawStatus as ProposalStatus | 'all') : 'waiting';
  const supplierId = get('review_supplier');
  const rows = all.filter((p) => (status === 'all' || p.status === status) && (!supplierId || p.supplierId === supplierId));
  const open = all.find((p) => p.id === get('proposal'));
  const openSupplier = open && suppliers.find((s) => s.id === open.supplierId);
  const offering = [...new Map(all.map((p) => [p.supplierId, p.supplierName])).entries()].sort(([, a], [, b]) => a.localeCompare(b));
  const clear = () => set({ review_status: null, review_supplier: null });
  const chips: FilterChip[] = [
    ...(status !== 'waiting' ? [{ key: 'status', label: status === 'all' ? 'All statuses' : PROPOSAL_STATUS_LABEL[status], onRemove: () => set({ review_status: null }) }] : []),
    ...(supplierId ? [{ key: 'supplier', label: offering.find(([id]) => id === supplierId)?.[1] ?? 'One supplier', onRemove: () => set({ review_supplier: null }) }] : []),
  ];

  const columns: Column<ProductProposal>[] = [
    {
      id: 'product', header: 'Product', mobile: 'title', sortValue: (p) => p.details.name.toLowerCase(),
      cell: (p) => <span className="flex min-w-0 flex-col"><span>{p.details.name}</span><span className="text-xs font-normal text-muted-foreground">{p.details.category}</span></span>,
    },
    {
      id: 'supplier', header: 'Supplier', mobile: 'subtitle', sortValue: (p) => p.supplierName.toLowerCase(),
      cell: (p) => <span className="flex min-w-0 flex-col"><span>{p.supplierName}</span><span className="text-xs text-muted-foreground">{supplierTermsLabel(p)}</span></span>,
    },
    {
      id: 'price', header: 'Price', align: 'right', mobile: 'value', sortValue: (p) => p.details.price,
      cell: (p) => (
        <span className="flex flex-col items-end">
          <span className="whitespace-nowrap">{formatMoney(p.details.price)}<span className="text-xs text-muted-foreground"> per {perUnit(p.details.unit)}</span></span>
          <span className="text-xs text-muted-foreground">{p.terms === 'partner' ? 'Shelf price' : 'They charge us'}</span>
        </span>
      ),
    },
    {
      id: 'rate', header: 'Commission rate', align: 'right', mobile: 'meta', sortValue: (p) => p.details.commissionPct ?? null,
      cell: (p) => (p.details.commissionPct != null ? <>{p.details.commissionPct}%<span className="text-muted-foreground md:hidden"> commission</span></> : <span className="text-muted-foreground"><span className="max-md:hidden">None</span><span className="md:hidden">No commission</span></span>),
    },
    { id: 'sent', header: 'Sent', mobile: 'meta', sortValue: (p) => p.sentAt, cell: (p) => formatDate(p.sentAt, { day: 'numeric', month: 'short' }) },
    {
      id: 'status', header: 'Status', mobile: 'meta', sortValue: (p) => STATUSES.indexOf(p.status),
      cell: (p) => (
        <span className="inline-flex flex-col items-start gap-0.5">
          <StatusBadge tone={proposalTone(p.status, 'staff')}>{PROPOSAL_STATUS_LABEL[p.status]}</StatusBadge>
          {p.status === 'waiting' && p.reviewedDetails && <span className="text-xs text-muted-foreground">Sent back to you</span>}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <FilterBar
        filters={
          <>
            <FilterSelect ariaLabel="Review status" size="compact" value={status} onChange={(v) => set({ review_status: v === 'waiting' ? null : v })} options={[...STATUSES.map((s) => ({ value: s, label: PROPOSAL_STATUS_LABEL[s] })), { value: 'all', label: 'All statuses' }]} />
            <FilterSelect ariaLabel="Supplier" size="compact" value={supplierId ?? 'all'} onChange={(v) => set({ review_supplier: v === 'all' ? null : v })} options={[{ value: 'all', label: 'All suppliers' }, ...offering.map(([id, name]) => ({ value: id, label: name }))]} />
          </>
        }
        chips={chips}
        onClearAll={clear}
        resultLabel={isPending ? undefined : plural(rows.length, 'product')}
      />
      <SectionErrorBoundary label="Product reviews" resetKey={`${status}-${supplierId}`}>
        <DataTable
          label="Product reviews" columns={columns} rows={isPending ? undefined : rows} loading={isPending} getRowId={(p) => p.id}
          onRowClick={(p) => set({ proposal: p.id })} defaultSort={{ id: 'sent', dir: 'asc' }} resetPageKey={`${status}-${supplierId}`}
          empty={error
            ? <EmptyState size="compact" icon={<PackageCheck />} title="Product reviews did not load" description="Check your connection and try again." action={<Button variant="outline" size="sm" onClick={() => void refetch()}>Try again</Button>} />
            : chips.length > 0
              ? <EmptyState size="compact" icon={<PackageCheck />} title="No products to show" description="No offered products match these filters." action={<button type="button" onClick={clear} className="text-sm font-medium text-primary hover:underline">Clear filters</button>} />
              : <EmptyState size="compact" icon={<PackageCheck />} title="No products waiting" description="Products suppliers offer in their portal wait here for your answer." />}
        />
      </SectionErrorBoundary>
      {open && <ProposalDrawer key={open.id} proposal={open} supplier={openSupplier && { terms: openSupplier.terms === 'partner' ? 'partner' : 'upfront', isActive: openSupplier.isActive }} onClose={() => set({ proposal: null })} />}
    </div>
  );
}
