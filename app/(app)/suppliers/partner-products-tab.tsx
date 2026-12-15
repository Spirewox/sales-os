'use client';

import Link from 'next/link';
import { Boxes } from 'lucide-react';
import { useStockLogs } from '@/hooks/use-queries';
import type { InventoryItem, StockLog } from '@/types';
import { formatCount, formatMoney, plural } from '@/lib/format';
import { partnerProducts } from '@/lib/partner-products';
import { effectiveCommission, shelfUnitPrice } from '@/lib/partner-suppliers';
import { commissionSplit } from '@/lib/product-proposals';
import { EmptyState, StatusBadge } from '@/components/app';
import { perUnit } from '@/components/product-proposal-parts';
import { SupplierProductsTab } from './supplier-products-tab';
import { isSale } from './supplier-utils';

const qty = (n: number) => formatCount(Math.round(n * 100) / 100);

/** Every product this partner sells through us, with its commission rate, what they earn on one unit, and what they delivered and sold. */
export function PartnerProductsTab({ supplierId, inventory, deliveries }: Readonly<{ supplierId: string; inventory: InventoryItem[]; deliveries: StockLog[] }>) {
  // Same query as the list page, so this is usually cached.
  const { data: sales } = useStockLogs({ type: 'SALE', limit: 500 });
  const { rows, bought } = partnerProducts(supplierId, inventory, deliveries);
  if (rows.length === 0 && bought.length === 0) {
    return <EmptyState size="compact" icon={<Boxes />} title="No products yet" description="Products appear here once you accept one they offer, or add one for them in Inventory." />;
  }
  return (
    <div className="space-y-5">
    <ul className="space-y-2">
      {rows.map(({ item, ids, stock, deliveries: times, received, returned }) => {
        const sold = (sales?.data ?? []).filter((l) => isSale(l) && ids.includes(l.itemId)).reduce((n, l) => n + Math.abs(l.quantity), 0);
        // Less what went back to them, as on the Performance tab.
        const kept = received - returned;
        const price = shelfUnitPrice(item);
        const rate = effectiveCommission(item, { commissionPct: item.partnerCommissionPct });
        const { earns } = commissionSplit(price, rate);
        const per = perUnit(item.unitOfMeasure);
        return (
          <li key={item.sku} className="rounded-xl border p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <Link href={`/inventory?product=${item.id}`} className="text-sm font-medium hover:text-primary hover:underline">{item.name}</Link>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="font-mono">{item.sku}</span>
                  <span>{times > 0 ? `${plural(times, 'delivery', 'deliveries')}, ${qty(received)} ${item.unitOfMeasure} received` : 'No deliveries yet'}</span>
                  {returned > 0 && <span>{qty(returned)} {item.unitOfMeasure} returned</span>}
                  {kept > 0 && sold > 0 && <span>{Math.min(100, Math.round((sold / kept) * 100))}% sold</span>}
                  <span>{stock > 0 ? `${qty(stock)} ${item.unitOfMeasure} in stock` : 'None in stock'}</span>
                  {item.isActive === false && <StatusBadge tone="neutral">Archived</StatusBadge>}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-semibold tabular-nums">{rate}%</p>
                <p className="text-xs text-muted-foreground">commission rate</p>
              </div>
            </div>
            <p className="mt-2 border-t pt-2 text-xs text-muted-foreground tabular-nums">Shelf price {formatMoney(price)} per {per}. They earn <span className="font-medium text-foreground">{formatMoney(earns)}</span>, we keep {formatMoney(price - earns)}.</p>
          </li>
        );
      })}
    </ul>
    {bought.length > 0 && (
      <section aria-label="Bought before they became a partner" className="space-y-3">
        <h3 className="text-sm font-semibold">Bought before they became a partner</h3>
        <SupplierProductsTab purchases={bought} inventory={inventory} />
      </section>
    )}
    </div>
  );
}
