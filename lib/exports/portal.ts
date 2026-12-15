import { csvDate, type ExportColumn } from '@/lib/export';
import type { PortalDelivery, PortalPerformance, PortalProduct, PortalTerms } from '@/lib/portal-types';

const POSITION: Record<PortalProduct['comparison']['position'], string> = { lower: 'Lower', same: 'Same', higher: 'Higher', none: 'No other supplier' };

/** A supplier's products in their portal: stock left, how it sells and how their price compares. */
export const PORTAL_PRODUCT_COLUMNS: ExportColumn<PortalProduct>[] = [
  { header: 'Product', value: (p) => p.name },
  { header: 'SKU', value: (p) => p.sku },
  { header: 'Unit', value: (p) => p.unit },
  { header: 'Shelf price', value: (p) => p.shelfPrice },
  { header: 'Commission rate %', value: (p) => p.commissionPct },
  { header: 'Stock left', value: (p) => p.stockLeft },
  { header: 'Low stock', value: (p) => (p.low ? 'Yes' : 'No') },
  { header: 'Units sold', value: (p) => p.unitsSold },
  { header: 'Sell-through %', value: (p) => p.sellThrough },
  { header: 'Last sold', value: (p) => csvDate(p.lastSold ?? null) },
  { header: 'Your price', value: (p) => p.comparison.own },
  { header: 'Lowest other price', value: (p) => p.comparison.lowestOther ?? undefined },
  { header: 'Lowest price from', value: (p) => p.comparison.lowestSupplier },
  { header: 'Compared', value: (p) => POSITION[p.comparison.position] },
  { header: 'Estimated', value: (p) => (p.estimated ? 'Shared with other suppliers' : '') },
];

/** Deliveries: the price we paid (pay up front) or the shelf price (partners). */
export function portalDeliveryColumns(terms: PortalTerms): ExportColumn<PortalDelivery>[] {
  return [
    { header: 'Date', value: (d) => csvDate(d.date) },
    { header: 'Type', value: (d) => (d.kind === 'return' ? 'Returned to you' : 'Delivery') },
    { header: 'Product', value: (d) => d.productName },
    { header: 'Quantity', value: (d) => d.quantity },
    { header: 'Unit', value: (d) => d.unit },
    { header: 'Location', value: (d) => d.location },
    { header: terms === 'partner' ? 'Shelf price' : 'Price we paid', value: (d) => d.price },
    { header: 'Batch', value: (d) => d.batch },
    { header: 'Expiry', value: (d) => csvDate(d.expiry ?? null) },
    { header: 'Reason', value: (d) => d.reason },
  ];
}

type ProductPerf = PortalPerformance['byProduct'][number];

/** Performance by product; only partners see sales value (at shelf price). */
export function portalPerformanceColumns(terms: PortalTerms): ExportColumn<ProductPerf>[] {
  return [
    { header: 'Product', value: (p) => p.name },
    { header: 'Units sold', value: (p) => p.units },
    { header: 'Unit', value: (p) => p.unit },
    { header: 'Sales', value: (p) => p.transactions },
    { header: 'Sell-through %', value: (p) => p.sellThrough },
    { header: 'Last sold', value: (p) => csvDate(p.lastSold ?? null) },
    ...(terms === 'partner' ? [{ header: 'Sales value', value: (p: ProductPerf) => p.salesValue }] : []),
    { header: 'Estimated', value: (p) => (p.estimated ? 'Shared with other suppliers' : '') },
  ];
}
