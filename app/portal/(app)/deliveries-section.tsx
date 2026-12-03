'use client';

import { Truck } from 'lucide-react';
import { usePortalDeliveries } from '@/hooks/use-portal';
import { useExport } from '@/hooks/use-export';
import { formatDate, formatMoney } from '@/lib/format';
import { formatStockQuantity } from '@/lib/format-carton-stock';
import { periodLabel, type Period } from '@/lib/period';
import type { PortalDelivery, PortalTerms } from '@/lib/portal';
import { portalDeliveryColumns } from '@/lib/exports/portal';
import { DataTable, EmptyState, StatusBadge, type Column } from '@/components/app';

/** Every delivery in the period, with the price we paid (pay up front) or the shelf price (partners). */
export function DeliveriesSection({ period, terms, supplier }: Readonly<{ period: Period; terms: PortalTerms; supplier: string }>) {
  const { data = [], isPending } = usePortalDeliveries(period);
  const partner = terms === 'partner';
  const exporter = useExport<PortalDelivery>({
    module: 'portal-deliveries', title: `${supplier} deliveries`, noun: { one: 'delivery', many: 'deliveries' },
    columns: portalDeliveryColumns(terms), filters: () => [periodLabel(period)],
    fetchPage: async () => ({ items: data, totalPages: 1 }), disabled: data.length === 0,
  });
  const columns: Column<PortalDelivery>[] = [
    { id: 'date', header: 'Date', mobile: 'meta', sortValue: (d) => d.date, cell: (d) => formatDate(d.date, { day: 'numeric', month: 'short', year: '2-digit' }) },
    {
      id: 'product', header: 'Product', mobile: 'title', sortValue: (d) => d.productName.toLowerCase(),
      cell: (d) => (
        <span className="flex min-w-0 flex-col">
          <span className="inline-flex flex-wrap items-center gap-1.5">{d.productName}{d.kind === 'return' && <StatusBadge tone="neutral">Returned to you</StatusBadge>}</span>
          {d.reason && <span className="text-xs text-muted-foreground">{d.reason}</span>}
        </span>
      ),
    },
    { id: 'qty', header: 'Quantity', align: 'right', mobile: 'meta', sortValue: (d) => d.quantity, cell: (d) => <span className="whitespace-nowrap">{formatStockQuantity(d.quantity, d.unit)} {d.unit}</span> },
    { id: 'location', header: 'Location', hideBelow: 'lg', cell: (d) => d.location || '-' },
    { id: 'price', header: partner ? 'Shelf price' : 'Price we paid', align: 'right', mobile: 'value', sortValue: (d) => d.price, cell: (d) => formatMoney(d.price) },
    { id: 'expiry', header: 'Expiry', hideBelow: 'xl', cell: (d) => (d.expiry ? formatDate(d.expiry) : '-') },
  ];
  return (
    <div className="space-y-3">
      <div className="flex justify-end">{exporter.menu}</div>
      <DataTable
        label="Deliveries" columns={columns} rows={data} getRowId={(d) => d.id} loading={isPending} defaultSort={{ id: 'date', dir: 'desc' }} pageSize={25}
        empty={<EmptyState size="compact" icon={<Truck />} title="No deliveries in this period" description="Deliveries to Fudfarmer show here once they are received." />}
      />
    </div>
  );
}
