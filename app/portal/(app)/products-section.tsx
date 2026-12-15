'use client';

import { Package } from 'lucide-react';
import { usePortalProducts } from '@/hooks/use-portal';
import { useExport } from '@/hooks/use-export';
import { formatDate, formatMoney } from '@/lib/format';
import { formatStockQuantity } from '@/lib/format-carton-stock';
import type { PortalProduct } from '@/lib/portal';
import { PORTAL_PRODUCT_COLUMNS } from '@/lib/exports/portal';
import type { PortalTerms } from '@/lib/portal-types';
import { DataTable, EmptyState, StatusBadge, type Column, type Tone } from '@/components/app';
import { OffersSection } from './offers-section';

const POSITION: Record<PortalProduct['comparison']['position'], { label: string; tone: Tone }> = {
  lower: { label: 'Lower', tone: 'good' },
  same: { label: 'Same', tone: 'neutral' },
  higher: { label: 'Higher', tone: 'warning' },
  none: { label: 'No other supplier', tone: 'neutral' },
};

/** Stock left on our shelves, how each product sells, and how the supplier's price compares (other suppliers unnamed). */
export function ProductsSection({ supplier, terms }: Readonly<{ supplier: string; terms: PortalTerms }>) {
  const { data = [], isPending } = usePortalProducts();
  const exporter = useExport<PortalProduct>({
    module: 'portal-products', title: `${supplier} products`, noun: { one: 'product', many: 'products' },
    columns: PORTAL_PRODUCT_COLUMNS, fetchPage: async () => ({ items: data, totalPages: 1 }), disabled: data.length === 0,
  });
  const partner = terms === 'partner';
  const columns: Column<PortalProduct>[] = [
    {
      id: 'product', header: 'Product', mobile: 'title', sortValue: (p) => p.name.toLowerCase(),
      cell: (p) => (
        <span className="flex min-w-0 flex-col">
          <span>{p.name}</span>
          <span className="text-xs font-normal text-muted-foreground">
            <span className="font-mono">{p.sku}</span>
            {p.estimated ? ', estimated, shared with other suppliers' : ''}
          </span>
        </span>
      ),
    },
    {
      id: 'stock', header: 'Stock left', align: 'right', mobile: 'value', sortValue: (p) => p.stockLeft,
      cell: (p) => (
        <span className="flex flex-col items-end">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">{p.low && <StatusBadge tone="warning">Low</StatusBadge>}{formatStockQuantity(p.stockLeft, p.unit)} {p.unit}</span>
          {p.stockByLocation.length > 1 && <span className="text-xs text-muted-foreground">{p.stockByLocation.map((l) => `${l.location} ${formatStockQuantity(l.stock, p.unit)}`).join(', ')}</span>}
          {p.stockByLocation.length === 1 && <span className="text-xs text-muted-foreground">{p.stockByLocation[0].location}</span>}
        </span>
      ),
    },
    { id: 'sell', header: 'Sell-through', align: 'right', hideBelow: 'lg', sortValue: (p) => p.sellThrough, cell: (p) => `${p.sellThrough}%` },
    { id: 'last', header: 'Last sold', hideBelow: 'xl', sortValue: (p) => p.lastSold ?? '', cell: (p) => (p.lastSold ? formatDate(p.lastSold, { day: 'numeric', month: 'short' }) : 'Not yet') },
    ...(partner ? [
      { id: 'shelf', header: 'Shelf price', align: 'right', hideBelow: 'lg', sortValue: (p) => p.shelfPrice ?? 0, cell: (p) => formatMoney(p.shelfPrice) },
      { id: 'rate', header: 'Commission rate', align: 'right', mobile: 'meta', sortValue: (p) => p.commissionPct ?? 0, cell: (p) => <>{p.commissionPct}%<span className="text-muted-foreground md:hidden"> commission on {formatMoney(p.shelfPrice)}</span></> },
    ] satisfies Column<PortalProduct>[] : []),
    {
      id: 'price', header: 'Your price', align: 'right', mobile: 'meta', sortValue: (p) => p.comparison.own,
      cell: (p) => (
        <span className="flex flex-col items-end gap-0.5">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            {formatMoney(p.comparison.own)}
            {p.comparison.position !== 'none' && <StatusBadge tone={POSITION[p.comparison.position].tone}>{POSITION[p.comparison.position].label}</StatusBadge>}
          </span>
          {/* With nothing to compare against, say so under the price, like the lowest price line. */}
          {p.comparison.position === 'none' && <span className="text-xs text-muted-foreground">No other supplier</span>}
          {/* The cheapest supplier's name, as plain text: no link to their profile. */}
          {p.comparison.lowestOther != null && <span className="text-xs text-muted-foreground">Lowest {formatMoney(p.comparison.lowestOther)}{p.comparison.lowestSupplier ? ` from ${p.comparison.lowestSupplier}` : ''}</span>}
        </span>
      ),
    },
  ];
  return (
    <div className="space-y-6">
      <OffersSection terms={terms} />
      <section aria-labelledby="stocked" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 id="stocked" className="text-sm font-semibold">Products at Fudfarmer</h2>
            <p className="text-xs text-muted-foreground">{partner
              ? 'Your price is what you earn per unit: the shelf price less our commission. We compare it with the lowest price another supplier gives us.'
              : 'Your price is what we pay you per unit, compared with the lowest price another supplier gives us for the same product.'}</p>
          </div>
          {exporter.menu}
        </div>
        <DataTable
          label="Products" columns={columns} rows={data} getRowId={(p) => p.id} loading={isPending} defaultSort={{ id: 'product', dir: 'asc' }} pageSize={25}
          empty={<EmptyState size="compact" icon={<Package />} title="No products yet" description="Products appear once Fudfarmer has received them from you." />}
        />
      </section>
    </div>
  );
}
