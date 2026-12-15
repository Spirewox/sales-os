'use client';

import Link from 'next/link';
import { Boxes } from 'lucide-react';
import type { InventoryItem } from '@/types';
import { formatCount, formatMoney } from '@/lib/format';
import { effectiveCommission, shelfUnitPrice } from '@/lib/partner-suppliers';
import { commissionSplit } from '@/lib/product-proposals';
import { EmptyState } from '@/components/app';
import { perUnit } from '@/components/product-proposal-parts';

/** A partner's products, one row per SKU across locations, whether or not any stock has arrived. */
export function partnerProducts(supplierId: string, inventory: InventoryItem[]): { item: InventoryItem; stock: number }[] {
  const bySku = new Map<string, { item: InventoryItem; stock: number }>();
  for (const i of inventory) {
    if (i.partnerSupplierId !== supplierId || i.isActive === false) continue;
    const row = bySku.get(i.sku) ?? { item: i, stock: 0 };
    row.stock += Math.max(0, i.currentStock);
    bySku.set(i.sku, row);
  }
  return [...bySku.values()].sort((a, b) => a.item.name.localeCompare(b.item.name));
}

/** Every product this partner sells through us, with its own commission rate and what they earn on one unit. */
export function PartnerProductsTab({ supplierId, inventory }: Readonly<{ supplierId: string; inventory: InventoryItem[] }>) {
  const rows = partnerProducts(supplierId, inventory);
  if (rows.length === 0) {
    return <EmptyState size="compact" icon={<Boxes />} title="No products yet" description="Products appear here once you accept one they offer, or add one for them in Inventory." />;
  }
  return (
    <ul className="space-y-2">
      {rows.map(({ item, stock }) => {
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
                  <span>{stock > 0 ? `${formatCount(Math.round(stock * 100) / 100)} ${item.unitOfMeasure} in stock` : 'None in stock'}</span>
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
  );
}
