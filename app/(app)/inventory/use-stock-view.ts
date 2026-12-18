'use client';

import { useMemo } from 'react';
import type { InventoryItem, StockLog } from '@/types';
import { useDebouncedUrlField, useUrlState } from '@/hooks/use-url-state';
import { filterByArchiveStatus, parseArchiveStatus } from '@/lib/inventory-archive';
import { buildFifoBatches, expiringOpenBatches, stockState, type FifoBatch, type ProductCategory } from './inventory-utils';

export type StockFilter = 'low' | 'out' | 'below' | 'expiring';
const STOCK_FILTERS: StockFilter[] = ['low', 'out', 'below', 'expiring'];

/**
 * Stock tab filters (URL: ?q=, ?category=, ?stock=low|out|below|expiring, ?sku=id,id, ?status=archived|all)
 * and the rows they select. `items` is every product in the app location, archived ones included:
 * the counts behind the KPIs use active products only, the list follows the Status filter.
 */
export function useStockView(allItems: InventoryItem[], logs: StockLog[]) {
  const { get, set } = useUrlState();
  const urlSearch = get('q') ?? '';
  const category = (get('category') ?? 'All') as ProductCategory | 'All';
  const rawStock = get('stock') as StockFilter | null;
  const stockFilter = rawStock && STOCK_FILTERS.includes(rawStock) ? rawStock : null;
  const skuParam = get('sku') ?? '';
  const status = parseArchiveStatus(get('status'));
  // KPIs and alerts count active products; the list shows the chosen status.
  const items = useMemo(() => filterByArchiveStatus(allItems, 'active'), [allItems]);
  const listItems = useMemo(() => filterByArchiveStatus(allItems, status), [allItems, status]);
  const skuIds = useMemo(() => (skuParam ? skuParam.split(',').filter(Boolean) : []), [skuParam]);

  // Search types locally and writes the URL after a pause.
  const [search, setSearch] = useDebouncedUrlField('q', urlSearch, set);

  /** Open batches per product from the hub ledger (newest 200 movements). */
  const openBatchesByItem = useMemo(() => {
    const map = new Map<string, FifoBatch[]>();
    for (const item of items) map.set(item.id, buildFifoBatches(logs, item.id));
    return map;
  }, [items, logs]);

  const expiringByItem = useMemo(() => {
    const map = new Map<string, FifoBatch[]>();
    for (const [id, batches] of openBatchesByItem) {
      const exp = expiringOpenBatches(batches);
      if (exp.length) map.set(id, exp);
    }
    return map;
  }, [openBatchesByItem]);

  const nextExpiryByItem = useMemo(() => {
    const map = new Map<string, string>();
    for (const [id, batches] of openBatchesByItem) {
      const next = batches.map((b) => b.expiryDate).filter((d): d is string => !!d).sort()[0];
      if (next) map.set(id, next);
    }
    return map;
  }, [openBatchesByItem]);

  const counts = useMemo(() => {
    let low = 0;
    let out = 0;
    // At or below minimum, out of stock included (the old "critically low" alert list).
    const belowMinimum: InventoryItem[] = [];
    for (const i of items) {
      const s = stockState(i);
      if (s === 'Low') low += 1;
      else if (s === 'Out') out += 1;
      if (s !== 'In stock') belowMinimum.push(i);
    }
    let expiringBatches = 0;
    for (const b of expiringByItem.values()) expiringBatches += b.length;
    return { low, out, expiring: expiringByItem.size, expiringBatches, belowMinimum };
  }, [items, expiringByItem]);

  const filteredItems = useMemo(() => {
    const q = urlSearch.trim().toLowerCase();
    return listItems.filter((i) => {
      if (q && !i.name.toLowerCase().includes(q) && !i.sku.toLowerCase().includes(q)) return false;
      if (category !== 'All' && i.category !== category) return false;
      if (skuIds.length && !skuIds.includes(i.id)) return false;
      if (stockFilter === 'low' && stockState(i) !== 'Low') return false;
      if (stockFilter === 'out' && stockState(i) !== 'Out') return false;
      if (stockFilter === 'below' && stockState(i) === 'In stock') return false;
      if (stockFilter === 'expiring' && !expiringByItem.has(i.id)) return false;
      return true;
    });
  }, [listItems, urlSearch, category, skuIds, stockFilter, expiringByItem]);

  const skuOptions = useMemo(
    () =>
      listItems
        .filter((item) => !!item.sku && (category === 'All' || item.category === category))
        .slice()
        .sort((a, b) => a.sku.localeCompare(b.sku) || a.name.localeCompare(b.name))
        .map((item) => ({ id: item.id, sku: item.sku, name: item.name, location: item.location })),
    [listItems, category],
  );

  const toggleStockFilter = (f: StockFilter) => set({ stock: stockFilter === f ? null : f });
  const showKitchen = () => { setSearch(''); set({ q: null, stock: null, sku: null, category: 'Kitchen' }); };
  const setCategory = (c: string) => set({ category: c === 'All' ? null : c, sku: null });
  const setSkuIds = (ids: string[]) => set({ sku: ids.length ? ids.join(',') : null });
  const clearAll = () => {
    setSearch('');
    set({ q: null, category: null, stock: null, sku: null, status: null });
  };
  const setStatus = (v: string) => set({ status: v === 'active' ? null : v });

  // Kitchen-only items use the kitchen categories, which the Outlet category list doesn't hold.
  const kitchenCategories = useMemo(
    () => [...new Set(listItems.filter((i) => i.kitchenOnly).map((i) => String(i.category)))].sort(),
    [listItems],
  );

  return {
    search, setSearch, urlSearch,
    category, setCategory, showKitchen, kitchenCategories,
    stockFilter, toggleStockFilter, clearStockFilter: () => set({ stock: null }),
    skuIds, setSkuIds, skuOptions,
    status, setStatus,
    filteredItems, counts, expiringByItem, nextExpiryByItem,
    clearAll,
  };
}

export type StockView = ReturnType<typeof useStockView>;
