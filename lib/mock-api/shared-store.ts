/**
 * Mock only: keeps product offers, the products they became, changed commission rates and offer alerts in
 * localStorage, so a supplier portal tab and a Sales OS tab on the same address see the same ones. It starts fresh
 * each day, since the sample data's dates follow today. Everything else in the mock still resets on reload.
 */
import type { ApiProduct } from '@/types/api';
import type { CrmNotification } from '@/lib/kitchen-types';
import type { ProductProposal } from '../product-proposals';
import { products as sampleProducts } from './data';

export type SharedDb = { proposals: ProductProposal[]; products: ApiProduct[]; notifications: CrmNotification[] };
type Store = Pick<Storage, 'getItem' | 'setItem'>;
type Saved = SharedDb & { day: string; rates: Record<string, number | undefined> };

const KEY = 'mock-product-offers';
const sampleIds = new Set(sampleProducts.map((p) => p._id));

export function saveShared(db: SharedDb, store: Store, today: string): void {
  const saved: Saved = {
    day: today,
    proposals: db.proposals,
    products: db.products.filter((p) => !sampleIds.has(p._id)),
    notifications: db.notifications.filter((n) => n.type === 'supplier.product_offered'),
    rates: Object.fromEntries(db.products.filter((p) => p.partner_supplier_id).map((p) => [p._id, p.commission_pct])),
  };
  try { store.setItem(KEY, JSON.stringify(saved)); } catch { /* storage full or blocked: this tab still works */ }
}

export function loadShared(db: SharedDb, store: Store, today: string): void {
  let saved: Saved | null = null;
  try { saved = JSON.parse(store.getItem(KEY) ?? 'null'); } catch { return; }
  if (!saved || saved.day !== today) return;
  db.proposals.splice(0, db.proposals.length, ...saved.proposals);
  for (const p of saved.products) if (!db.products.some((x) => x._id === p._id)) db.products.push(p);
  for (const n of [...saved.notifications].reverse()) if (!db.notifications.some((x) => x._id === n._id)) db.notifications.unshift(n);
  for (const p of db.products) if (saved.rates[p._id] != null) p.commission_pct = saved.rates[p._id];
}
