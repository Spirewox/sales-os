/**
 * The products shown on a partner's Products tab: one row per SKU across locations, whether or not stock has arrived,
 * with what they delivered. Archived products stay while they have deliveries, and so does anything we bought from
 * them before they became a partner. Pure so `npm test` can load it.
 */
type Item = { id: string; sku: string; name: string; currentStock: number; partnerSupplierId?: string; isActive?: boolean };
type Log = { itemId: string; quantity: number; type: string };

export type PartnerProduct<I> = { item: I; ids: string[]; stock: number; deliveries: number; received: number; returned: number };

const isReturn = (l: Log) => String(l.type).toUpperCase() === 'CONSIGNMENT_RETURN';

export function partnerProducts<I extends Item, L extends Log>(supplierId: string, inventory: I[], logs: L[]): { rows: PartnerProduct<I>[]; bought: L[] } {
  const bySku = new Map<string, PartnerProduct<I> & { active: boolean }>();
  const skuOf = new Map<string, string>();
  for (const i of inventory) {
    if (i.partnerSupplierId !== supplierId) continue;
    const active = i.isActive !== false;
    const row = bySku.get(i.sku) ?? { item: i, ids: [], stock: 0, deliveries: 0, received: 0, returned: 0, active };
    if (active && !row.active) { row.item = i; row.active = true; }
    row.ids.push(i.id);
    row.stock += Math.max(0, i.currentStock);
    bySku.set(i.sku, row);
    skuOf.set(i.id, i.sku);
  }
  const bought: L[] = [];
  for (const l of logs) {
    const row = bySku.get(skuOf.get(l.itemId) ?? '');
    if (!row) bought.push(l);
    else if (isReturn(l)) row.returned += Math.abs(l.quantity);
    else { row.deliveries += 1; row.received += Math.abs(l.quantity); }
  }
  const rows = [...bySku.values()].filter((r) => r.active || r.deliveries > 0).sort((a, b) => a.item.name.localeCompare(b.item.name));
  return { rows, bought };
}
