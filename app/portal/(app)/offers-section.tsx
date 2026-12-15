'use client';

import { useState } from 'react';
import { PackagePlus, Plus } from 'lucide-react';
import { usePortalOffers } from '@/hooks/use-portal';
import { useUrlState } from '@/hooks/use-url-state';
import { formatDate, formatMoney } from '@/lib/format';
import type { SupplierTerms } from '@/lib/partner-suppliers';
import { PROPOSAL_STATUS_LABEL, proposalTone, type PortalProposal } from '@/lib/product-proposals';
import { DataTable, EmptyState, StatusBadge, type Column } from '@/components/app';
import { perUnit } from '@/components/product-proposal-parts';
import { Button } from '@/components/ui/button';
import { OfferDrawer } from './offer-drawer';
import { OfferForm } from './offer-form';

/**
 * Products the supplier has offered and Fudfarmer hasn't received yet: add one, see where each stands, and answer
 * change requests. `?offer=<id>` opens one.
 */
export function OffersSection({ terms }: Readonly<{ terms: SupplierTerms }>) {
  const { data: offers = [], isPending, error, refetch } = usePortalOffers();
  const { get, set } = useUrlState();
  // The offer as it was when Edit was pressed, so a refresh underneath can't swap the version being edited.
  const [form, setForm] = useState<{ offer?: PortalProposal } | null>(null);
  const openOffer = offers.find((o) => o.id === get('offer'));
  const partner = terms === 'partner';
  // The ones waiting on the supplier come first.
  const rows = [...offers].sort((a, b) => Number(b.status === 'changes') - Number(a.status === 'changes'));

  const columns: Column<PortalProposal>[] = [
    {
      id: 'product', header: 'Product', mobile: 'title',
      cell: (o) => (
        <span className="flex min-w-0 flex-col">
          <span>{o.details.name}</span>
          <span className="text-xs font-normal text-muted-foreground">{o.details.category}, sent {formatDate(o.sentAt, { day: 'numeric', month: 'short' })}</span>
        </span>
      ),
    },
    {
      id: 'price', header: partner ? 'Shelf price' : 'Your price', align: 'right', mobile: 'value',
      cell: (o) => <span className="whitespace-nowrap">{formatMoney(o.details.price)}<span className="text-xs text-muted-foreground"> per {perUnit(o.details.unit)}</span></span>,
    },
    ...(partner ? [{ id: 'rate', header: 'Commission rate', align: 'right', mobile: 'meta', cell: (o) => <>{o.details.commissionPct ?? '-'}%<span className="text-muted-foreground md:hidden"> commission</span></> } satisfies Column<PortalProposal>] : []),
    {
      id: 'status', header: 'Status', mobile: 'meta',
      cell: (o) => (
        <span className="inline-flex flex-col items-start gap-0.5">
          <StatusBadge tone={proposalTone(o.status, 'supplier')}>{PROPOSAL_STATUS_LABEL[o.status]}</StatusBadge>
          {o.awaitingDelivery && <span className="text-xs text-muted-foreground">Awaiting first delivery</span>}
          {o.termsChanged && <span className="text-xs text-muted-foreground">{partner ? 'Needs a shelf price' : 'Needs your price'}</span>}
          {o.status === 'changes' && partner && o.suggestedCommission != null && <span className="text-xs text-muted-foreground">Suggested {o.suggestedCommission}%</span>}
        </span>
      ),
    },
  ];

  return (
    <section aria-labelledby="offers" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 id="offers" className="text-sm font-semibold">Products you&apos;ve offered</h2>
          <p className="text-xs text-muted-foreground">New products Fudfarmer is reviewing, or has accepted and is waiting to receive.</p>
        </div>
        <Button size="control" onClick={() => setForm({})}><Plus aria-hidden /> Add product</Button>
      </div>
      <DataTable
        label="Products you've offered" columns={columns} rows={isPending ? undefined : rows} getRowId={(o) => o.id} loading={isPending} pageSize={10}
        onRowClick={(o) => set({ offer: o.id })}
        empty={error
          ? <EmptyState size="compact" icon={<PackagePlus />} title="These did not load" description="Check your connection and try again." action={<Button variant="outline" size="sm" onClick={() => void refetch()}>Try again</Button>} />
          : <EmptyState size="compact" icon={<PackagePlus />} title="No products waiting" description="Add a product you would like to supply. Fudfarmer reviews it and answers here and by email." />}
      />
      {openOffer && !form && <OfferDrawer offer={openOffer} terms={terms} onEdit={() => setForm({ offer: openOffer })} onClose={() => set({ offer: null })} />}
      {form && <OfferForm terms={terms} offers={offers} offer={form.offer} onClose={() => setForm(null)} />}
    </section>
  );
}
