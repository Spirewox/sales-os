'use client';

import { BarChart3 } from 'lucide-react';
import { usePortalPerformance } from '@/hooks/use-portal';
import { useExport } from '@/hooks/use-export';
import { formatCount, formatDate, formatMoney } from '@/lib/format';
import { formatStockQuantity } from '@/lib/format-carton-stock';
import { periodLabel, type Period } from '@/lib/period';
import type { PortalPerformance, PortalTerms } from '@/lib/portal';
import { portalPerformanceColumns } from '@/lib/exports/portal';
import { DataTable, EmptyState, KpiStrip, type Column, type KpiCell } from '@/components/app';
import { TrendChart } from './trend-chart';

type Row = PortalPerformance['byProduct'][number];

/** How the supplier's products sell. Never our profit; sales value only for partners, at shelf price. */
export function PerformanceSection({ period, terms, supplier }: Readonly<{ period: Period; terms: PortalTerms; supplier: string }>) {
  const { data: p, isPending } = usePortalPerformance(period);
  const partner = terms === 'partner';
  const rows = p?.byProduct ?? [];
  const exporter = useExport<Row>({
    module: 'portal-performance', title: `${supplier} performance`, noun: { one: 'product', many: 'products' },
    columns: portalPerformanceColumns(terms), filters: () => [periodLabel(period)],
    fetchPage: async () => ({ items: rows, totalPages: 1 }), disabled: rows.length === 0,
  });
  const cells: KpiCell[] = [
    { label: 'Units sold', value: formatCount(p?.unitsSold ?? 0), detail: periodLabel(period) },
    { label: 'Sales', value: formatCount(p?.transactions ?? 0), detail: `${p?.perMonth ?? 0} a month` },
    { label: 'Sell-through', value: `${p?.sellThrough ?? 0}%`, detail: 'Of units delivered' },
    { label: 'Last sold', value: p?.lastSold ? formatDate(p.lastSold, { day: 'numeric', month: 'short' }) : 'Not yet', detail: p?.bestSeller ? `Best seller: ${p.bestSeller.name}` : undefined },
  ];
  const columns: Column<Row>[] = [
    { id: 'product', header: 'Product', mobile: 'title', sortValue: (r) => r.name.toLowerCase(), cell: (r) => <span className="flex flex-col"><span>{r.name}</span>{r.estimated && <span className="text-xs text-muted-foreground">Estimated, shared with other suppliers</span>}</span> },
    { id: 'units', header: 'Units sold', align: 'right', mobile: 'value', sortValue: (r) => r.units, cell: (r) => <span className="whitespace-nowrap">{formatStockQuantity(r.units, r.unit)} {r.unit}</span> },
    { id: 'sales', header: 'Sales', align: 'right', hideBelow: 'lg', sortValue: (r) => r.transactions, cell: (r) => formatCount(r.transactions) },
    { id: 'sell', header: 'Sell-through', align: 'right', mobile: 'meta', sortValue: (r) => r.sellThrough, cell: (r) => `${r.sellThrough}%` },
    ...(partner ? [{ id: 'value', header: 'Sales value', align: 'right' as const, hideBelow: 'lg' as const, sortValue: (r: Row) => r.salesValue ?? 0, cell: (r: Row) => formatMoney(r.salesValue ?? 0) }] : []),
    { id: 'last', header: 'Last sold', hideBelow: 'xl', sortValue: (r) => r.lastSold ?? '', cell: (r) => (r.lastSold ? formatDate(r.lastSold, { day: 'numeric', month: 'short' }) : '-') },
  ];
  return (
    <div className="space-y-4">
      <KpiStrip label="Performance" cells={cells} loading={isPending} />
      <TrendChart label={partner ? 'Sales value by month, at shelf price' : 'Units sold by month'} money={partner} data={(p?.trend ?? []).map((t) => ({ month: t.month, value: partner ? t.salesValue ?? 0 : t.units }))} />
      <div className="flex justify-end">{exporter.menu}</div>
      <DataTable
        label="Performance by product" columns={columns} rows={rows} getRowId={(r) => r.name} loading={isPending} defaultSort={{ id: 'units', dir: 'desc' }} pageSize={25}
        empty={<EmptyState size="compact" icon={<BarChart3 />} title="Nothing sold yet" description="Sales of your products in this period show here." />}
      />
    </div>
  );
}
