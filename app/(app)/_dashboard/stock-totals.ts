import type { InventoryItem } from '@/types';
import { partnerStockAtShelf } from '@/lib/partner-suppliers';

/**
 * Product count and stock value at average unit cost, for the Dashboard's second KPI strip. Stock value counts
 * stock we own; partner stock is the partner's until it sells, so its shelf value is given apart.
 */
export function stockTotals(items: InventoryItem[]) {
  return {
    skus: items.length,
    value: items.reduce((a, i) => a + (i.partnerSupplierId ? 0 : i.currentStock * i.avgUnitCost), 0),
    partnerShelf: partnerStockAtShelf(items),
  };
}
