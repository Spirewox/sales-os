/**
 * Mock answers for the supplier portal (`portal/*`) and for staff managing portal access. Every response is built
 * from an allow-list of fields, so customers, prices charged, our costs and profit, staff names and other suppliers
 * never reach it (lib/portal.ts holds the rules; portal.test.ts sweeps every response). Kept apart from handler.ts so
 * `npm test` can load it.
 */
import type { ApiPortalUser, ApiProduct, ApiSale, ApiStockLog, ApiSupplier, ApiSupplierIssue } from '@/types/api';
import {
  cheapestOther, deliveryShare, inviteError, inviteState, priceComparison, splitByShare,
  type PortalDelivery, type PortalIssue, type PortalMe, type PortalOverview, type PortalPerformance, type PortalProduct,
} from '../portal';
import { effectiveCommission, lagosDayOf, shelfUnitPrice, type Statement, type StatementPayment } from '../partner-suppliers';
import { partnerStatements, type PartnerDb } from './partners';
import { isProfileComplete } from './supplier-profiles';

export type PortalDb = PartnerDb & {
  supplierIssues: ApiSupplierIssue[];
  portalUsers: ApiPortalUser[];
  hubs: { _id: string; hub_name: string }[];
};
type Ctx = { inRange: (date: string) => boolean };
type Result = { status: number; data: unknown };

const money = (n: number) => Math.round(n * 100) / 100;
const qty2 = (n: number) => Math.round(n * 100) / 100;
const refId = (v: unknown): string => (typeof v === 'string' ? v : (v as { _id?: string } | null)?._id ?? '');
const isLive = (s: ApiSale) => s.status !== 'Voided';
const upper = (t: string) => String(t).toUpperCase();
const month = (d: string) => String(d).slice(0, 7);

function supplierOf(db: PortalDb, id: string): ApiSupplier | undefined {
  return db.suppliers.find((s) => s._id === id);
}
const isPartner = (s?: ApiSupplier) => s?.terms === 'partner';

/** Whose purchase this is: the supplier id, or for older logs the supplier's name. */
function purchaseBy(db: PortalDb, l: ApiStockLog): string | undefined {
  if (l.supplier_id) return String(l.supplier_id);
  return db.suppliers.find((s) => s.name === l.supplier)?._id;
}

/**
 * What a supplier supplies, one entry per SKU with every location's record of it: a partner's own products, or each
 * SKU we bought from them (with the records at locations they never delivered to, since stock moves between them).
 */
type SkuGroup = { sku: string; records: ApiProduct[] };
function skusOf(db: PortalDb, supplierId: string): SkuGroup[] {
  const sup = supplierOf(db, supplierId);
  const active = db.products.filter((p) => p.is_active !== false);
  let skus: Set<string>;
  if (isPartner(sup)) skus = new Set(active.filter((p) => p.partner_supplier_id === supplierId).map((p) => p.sku));
  else {
    const ids = new Set(db.stockLogs.filter((l) => upper(l.type) === 'PURCHASE' && purchaseBy(db, l) === supplierId).map((l) => refId(l.item)));
    skus = new Set(active.filter((p) => ids.has(p._id)).map((p) => p.sku));
  }
  return [...skus].map((sku) => ({ sku, records: active.filter((p) => p.sku === sku) }));
}

/** Units each supplier delivered of a SKU, all time, at every location (purchases, or partner stock received). */
function deliveredBy(db: PortalDb, records: ApiProduct[]): Record<string, number> {
  const ids = new Set(records.map((r) => r._id));
  const out: Record<string, number> = {};
  for (const l of db.stockLogs) {
    if (!ids.has(refId(l.item))) continue;
    const t = upper(l.type);
    if (t !== 'PURCHASE' && t !== 'CONSIGNMENT_IN') continue;
    const by = purchaseBy(db, l);
    if (by) out[by] = (out[by] ?? 0) + Math.abs(l.quantity);
  }
  return out;
}

function saleItem(s: ApiSale) {
  return s.item ?? s.items?.[0];
}

/** This supplier's share of a SKU's sales and stock: all of a partner's own product, else their share of deliveries. */
function shareOf(db: PortalDb, supplierId: string, g: SkuGroup): { share: number; estimated: boolean } {
  const partnerOwner = g.records.find((r) => r.partner_supplier_id)?.partner_supplier_id;
  if (partnerOwner) return { share: partnerOwner === supplierId ? 1 : 0, estimated: false };
  const { share, shared } = deliveryShare(deliveredBy(db, g.records), supplierId);
  return { share, estimated: shared };
}

function salesOf(db: PortalDb, records: ApiProduct[], ctx?: Ctx): ApiSale[] {
  const ids = new Set(records.map((r) => r._id));
  return db.sales.filter((s) => isLive(s) && ids.has(saleItem(s)?.product_id ?? '') && (!ctx || ctx.inRange(s.date)));
}

// ── Overview ────────────────────────────────────────────────────────────────
export function portalOverview(db: PortalDb, supplierId: string, ctx: Ctx): PortalOverview {
  const partner = isPartner(supplierOf(db, supplierId));
  const groups = skusOf(db, supplierId);
  // Each location's record takes its SKU's share.
  const share = new Map(groups.flatMap((g) => { const { share: sh } = shareOf(db, supplierId, g); return g.records.map((r) => [r._id, sh] as const); }));
  const sales = salesOf(db, groups.flatMap((g) => g.records), ctx);
  const byMonth = new Map<string, { units: number; salesValue: number }>();
  let unitsSold = 0, salesValue = 0, earned = 0;
  for (const s of sales) {
    const it = saleItem(s)!;
    const units = splitByShare(it.quantity, share.get(it.product_id!) ?? 0);
    unitsSold += units;
    const m = byMonth.get(month(s.date)) ?? { units: 0, salesValue: 0 };
    m.units += units;
    if (partner) {
      const value = it.quantity * (it.unit_price ?? 0);
      salesValue += value;
      earned += it.partner_payout ?? 0;
      m.salesValue += value;
    }
    byMonth.set(month(s.date), m);
  }
  const deliveries = portalDeliveries(db, supplierId, ctx).filter((d) => d.kind === 'delivery');
  const overview: PortalOverview = {
    unitsSold: qty2(unitsSold),
    stockLeft: qty2(groups.flatMap((g) => g.records).reduce((t, p) => t + splitByShare(Math.max(0, p.current_stock), share.get(p._id) ?? 0), 0)),
    deliveries: { count: deliveries.length, value: money(deliveries.reduce((t, d) => t + d.quantity * d.price, 0)) },
    trend: [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([m, v]) => ({ month: m, units: qty2(v.units), ...(partner ? { salesValue: money(v.salesValue) } : {}) })),
  };
  if (partner) { overview.salesValue = money(salesValue); overview.earned = money(earned); }
  return overview;
}

// ── Deliveries ──────────────────────────────────────────────────────────────
export function portalDeliveries(db: PortalDb, supplierId: string, ctx: Ctx): PortalDelivery[] {
  const partner = isPartner(supplierOf(db, supplierId));
  const hubName = (id?: string) => db.hubs.find((h) => h._id === id)?.hub_name ?? '';
  return db.stockLogs
    .filter((l) => {
      const t = upper(l.type);
      const mine = partner ? (t === 'CONSIGNMENT_IN' || t === 'CONSIGNMENT_RETURN') : t === 'PURCHASE';
      return mine && purchaseBy(db, l) === supplierId && ctx.inRange(String(l.date));
    })
    .map((l) => {
      const product = db.products.find((p) => p._id === refId(l.item));
      return {
        id: l._id, date: String(l.date), productName: l.item_name, quantity: Math.abs(l.quantity), unit: l.uom,
        location: hubName(l.to_hub) || hubName(refId(product?.hub)) || '',
        kind: upper(l.type) === 'CONSIGNMENT_RETURN' ? 'return' : 'delivery',
        // What we paid for stock we bought; the shelf price for a partner's stock.
        price: partner ? l.unit_price : l.unit_cost,
        batch: l.batch_number, expiry: l.expiry_date, reason: upper(l.type) === 'CONSIGNMENT_RETURN' ? l.reason : undefined,
      } satisfies PortalDelivery;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

// ── Products ────────────────────────────────────────────────────────────────
/** Each supplier's latest price to us for a SKU, at any location. */
function latestPrices(db: PortalDb, records: ApiProduct[]): Map<string, { price: number; date: string }> {
  const ids = new Set(records.map((r) => r._id));
  const out = new Map<string, { price: number; date: string }>();
  for (const l of db.stockLogs) {
    if (!ids.has(refId(l.item)) || upper(l.type) !== 'PURCHASE') continue;
    const by = purchaseBy(db, l);
    if (!by) continue;
    const cur = out.get(by);
    if (!cur || String(l.date) > cur.date) out.set(by, { price: l.unit_cost, date: String(l.date) });
  }
  return out;
}

export function portalProducts(db: PortalDb, supplierId: string): PortalProduct[] {
  const sup = supplierOf(db, supplierId);
  // The comparison names the cheapest other supplier (name only, never their id).
  const named = (own: number, others: [string, { price: number }][]) => {
    const list = others.map(([id, v]) => ({ price: v.price, supplier: supplierOf(db, id)?.name ?? 'Another supplier' }));
    const c = priceComparison(own, list.map((o) => o.price));
    const cheapest = cheapestOther(list);
    return cheapest ? { ...c, lowestSupplier: cheapest.supplier } : c;
  };
  const hubName = (id: string) => db.hubs.find((h) => h._id === id)?.hub_name ?? '';
  return skusOf(db, supplierId).map((g) => {
    const p = g.records[0];
    const { share, estimated } = shareOf(db, supplierId, g);
    const sales = salesOf(db, g.records);
    const unitsSold = qty2(sales.reduce((t, x) => t + splitByShare(saleItem(x)!.quantity, share), 0));
    const delivered = deliveredBy(db, g.records)[supplierId] ?? 0;
    const lastSold = sales.reduce((m, x) => (x.date > m ? x.date : m), '');
    let comparison;
    if (p.partner_supplier_id) {
      const own = money(shelfUnitPrice({ unitOfMeasure: p.unit_of_measure, baseSellingPrice: p.base_selling_price, cartonPrice: p.carton_price }) * (1 - effectiveCommission({ commissionPct: p.commission_pct }, { commissionPct: sup?.commission_pct }) / 100));
      const compare = p.compare_with_sku ? db.products.filter((x) => x.sku === p.compare_with_sku) : [];
      comparison = named(own, compare.length ? [...latestPrices(db, compare).entries()] : []);
    } else {
      const prices = latestPrices(db, g.records);
      const own = prices.get(supplierId)?.price ?? 0;
      comparison = named(own, [...prices.entries()].filter(([id]) => id !== supplierId));
    }
    return {
      id: g.sku, name: p.name, sku: g.sku, unit: p.unit_of_measure,
      stockLeft: qty2(g.records.reduce((t, x) => t + splitByShare(Math.max(0, x.current_stock), share), 0)),
      stockByLocation: g.records.map((x) => ({ location: hubName(refId(x.hub)), stock: splitByShare(Math.max(0, x.current_stock), share) })),
      low: g.records.some((x) => x.current_stock <= x.min_stock_level),
      unitsSold,
      sellThrough: delivered > 0 ? Math.min(100, Math.round((unitsSold / delivered) * 100)) : 0,
      lastSold: lastSold || undefined,
      estimated,
      comparison,
      // Commission is agreed per product; only partners have one.
      ...(p.partner_supplier_id ? {
        commissionPct: effectiveCommission({ commissionPct: p.commission_pct }, { commissionPct: sup?.commission_pct }),
        shelfPrice: shelfUnitPrice({ unitOfMeasure: p.unit_of_measure, baseSellingPrice: p.base_selling_price, cartonPrice: p.carton_price }),
      } : {}),
    } satisfies PortalProduct;
  }).sort((a, b) => a.name.localeCompare(b.name));
}

// ── Performance ─────────────────────────────────────────────────────────────
export function portalPerformance(db: PortalDb, supplierId: string, ctx: Ctx): PortalPerformance {
  const partner = isPartner(supplierOf(db, supplierId));
  const groups = skusOf(db, supplierId);
  const byProduct = groups.map((g) => {
    const p = g.records[0];
    const { share, estimated } = shareOf(db, supplierId, g);
    const sales = salesOf(db, g.records, ctx);
    const units = qty2(sales.reduce((t, s) => t + splitByShare(saleItem(s)!.quantity, share), 0));
    const delivered = deliveredBy(db, g.records)[supplierId] ?? 0;
    const lastSold = sales.reduce((m, s) => (s.date > m ? s.date : m), '');
    return {
      name: p.name, unit: p.unit_of_measure, units, transactions: Math.round(sales.length * share),
      sellThrough: delivered > 0 ? Math.min(100, Math.round((units / delivered) * 100)) : 0,
      lastSold: lastSold || undefined, estimated,
      ...(partner ? { salesValue: money(sales.reduce((t, s) => t + saleItem(s)!.quantity * (saleItem(s)!.unit_price ?? 0), 0)) } : {}),
    };
  }).sort((a, b) => b.units - a.units);
  const overview = portalOverview(db, supplierId, ctx);
  const transactions = byProduct.reduce((t, p) => t + p.transactions, 0);
  const months = overview.trend.length;
  const delivered = groups.reduce((t, g) => t + (deliveredBy(db, g.records)[supplierId] ?? 0), 0);
  const lastSold = byProduct.reduce((m, p) => (p.lastSold && p.lastSold > m ? p.lastSold : m), '');
  const best = byProduct.find((p) => p.units > 0);
  return {
    unitsSold: overview.unitsSold, transactions,
    perMonth: months ? Math.round((transactions / months) * 10) / 10 : 0,
    lastSold: lastSold || undefined,
    sellThrough: delivered > 0 ? Math.min(100, Math.round((overview.unitsSold / delivered) * 100)) : 0,
    bestSeller: best ? { name: best.name, units: best.units } : undefined,
    trend: overview.trend,
    byProduct,
  };
}

// ── Issues ──────────────────────────────────────────────────────────────────
export function portalIssues(db: PortalDb, supplierId: string): PortalIssue[] {
  return db.supplierIssues
    .filter((i) => refId(i.supplier) === supplierId)
    .map((i) => {
      const related = i.related_item && typeof i.related_item === 'object' ? i.related_item.name : db.products.find((p) => p._id === i.related_item)?.name;
      return { id: i._id, date: i.date, type: i.type, severity: i.severity, productName: related, status: i.status, note: i.supplier_note } satisfies PortalIssue;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

// ── Statements ──────────────────────────────────────────────────────────────
/** Portal payments say `paid`, so `amount` (a sale's charged price) never appears in a portal response. */
export type PortalPayment = { id: string; paid: number; paidOn: string; reference: string; note?: string };
export type PortalStatement = Statement & { payments: PortalPayment[] };

/** A sale's reference for a partner: short, and no way back to the customer. */
const saleRef = (id?: string) => (id ? `S-${id.slice(-5).toUpperCase()}` : undefined);

function safeStatement(st: Statement & { payments: StatementPayment[] }): PortalStatement {
  return {
    ...st,
    // Staff-only follow-up flags and loss reasons (free text that may name staff) stay in Sales OS.
    lines: st.lines.map(({ flag: _flag, ...l }) => {
      void _flag;
      return { ...l, saleId: saleRef(l.saleId), note: l.kind === 'loss' ? 'Lost in our care' : l.note };
    }),
    payments: st.payments.map((p) => ({ id: p.id, paid: p.amount, paidOn: p.paidOn, reference: p.reference, note: p.note })),
  };
}

/** A partner's statements without lines, newest first; null for a pay-up-front supplier. */
export function portalStatements(db: PortalDb, supplierId: string, now: Date): Omit<PortalStatement, 'lines'>[] | null {
  if (!isPartner(supplierOf(db, supplierId))) return null;
  return partnerStatements(db, supplierId, lagosDayOf(now)).map((st) => {
    const { lines: _lines, ...rest } = safeStatement(st);
    void _lines;
    return rest;
  });
}

export function portalStatement(db: PortalDb, supplierId: string, month: string, now: Date): PortalStatement | null {
  if (!isPartner(supplierOf(db, supplierId))) return null;
  const st = partnerStatements(db, supplierId, lagosDayOf(now)).find((s) => s.month === month);
  return st ? safeStatement(st) : null;
}

// ── Access ──────────────────────────────────────────────────────────────────
const unauthorised = (message: string): Result => ({ status: 401, data: { message } });
const bad = (message: string): Result => ({ status: 400, data: { message } });

function activeUser(db: PortalDb, userId: string | null): ApiPortalUser | null {
  const u = userId ? db.portalUsers.find((x) => x._id === userId) : undefined;
  if (!u || u.status !== 'active') return null;
  return supplierOf(db, u.supplier_id)?.is_active === false ? null : u;
}

/** GET portal/me: the signed-in person and their supplier; 401 once removed or the supplier is deactivated. */
export function portalMe(db: PortalDb, userId: string | null): Result {
  const u = activeUser(db, userId);
  if (!u) return unauthorised('Your portal session has ended. Sign in again.');
  const s = supplierOf(db, u.supplier_id)!;
  const me: PortalMe = {
    user: { id: u._id, name: u.name, email: u.email },
    supplier: {
      id: s._id, name: s.name, terms: isPartner(s) ? 'partner' : 'upfront',
      // Until the supplier completes their profile (bank details included) the portal shows only that form.
      profileComplete: isProfileComplete(s),
    },
  };
  return { status: 200, data: me };
}

/** POST portal/auth/login (mock: any password). */
export function portalLogin(db: PortalDb, email: string): Result {
  // A person removed and invited again has an old removed record too: sign in with the one that isn't removed.
  const e = email.trim().toLowerCase();
  const u = db.portalUsers.find((x) => x.email.toLowerCase() === e && x.status === 'active');
  if (!u || !activeUser(db, u._id)) return unauthorised('That email has no portal access.');
  u.last_sign_in_at = new Date().toISOString();
  return { status: 200, data: { id: u._id } };
}

/** POST portal/auth/accept-invite: set a password from an invite link and sign in. */
export function acceptInvite(db: PortalDb, token: string, password: string, now: Date): Result {
  const u = db.portalUsers.find((x) => `inv_${x._id}` === token);
  if (!u) return bad('This link is not valid. Ask Fudfarmer to send a new one.');
  const state = inviteState({ status: u.status, invitedAt: u.invited_at, usedAt: u.used_at }, now);
  if (state === 'removed') return bad('This access was removed. Ask Fudfarmer if you still need it.');
  if (state === 'used') return bad('This link has already been used.');
  if (state === 'expired') return bad('This link has expired. Ask Fudfarmer to send a new one.');
  if (supplierOf(db, u.supplier_id)?.is_active === false) return bad('This supplier no longer has portal access. Ask Fudfarmer.');
  if ((password ?? '').length < 8) return bad('Choose a password of at least 8 characters.');
  u.status = 'active';
  u.used_at = now.toISOString();
  return { status: 200, data: { id: u._id } };
}

/** The invite details a link shows before the password is set. */
export function inviteInfo(db: PortalDb, token: string, now: Date): Result {
  const u = db.portalUsers.find((x) => `inv_${x._id}` === token);
  if (!u) return { status: 404, data: { state: 'invalid' } };
  return { status: 200, data: { state: inviteState({ status: u.status, invitedAt: u.invited_at, usedAt: u.used_at }, now), name: u.name, supplier: supplierOf(db, u.supplier_id)?.name ?? '' } };
}

// ── Staff side ──────────────────────────────────────────────────────────────
export function listPortalUsers(db: PortalDb, supplierId: string): ApiPortalUser[] {
  return db.portalUsers.filter((u) => u.supplier_id === supplierId);
}

let seq = 0;
export function invitePortalUser(db: PortalDb, supplierId: string, body: { name?: string; email?: string }, now: Date): Result {
  const name = String(body.name ?? '');
  const email = String(body.email ?? '').trim();
  const err = inviteError({ name, email }, listPortalUsers(db, supplierId));
  if (err) return bad(err);
  const user: ApiPortalUser = { _id: `pu_${Date.now().toString(36)}${(seq += 1)}`, name: name.trim(), email, supplier_id: supplierId, status: 'invited', invited_at: now.toISOString() };
  db.portalUsers.push(user);
  return { status: 200, data: { ...user, invite_link: `/portal/accept-invite?token=inv_${user._id}` } };
}

export function resendInvite(db: PortalDb, userId: string, now: Date): Result {
  const u = db.portalUsers.find((x) => x._id === userId);
  if (!u) return { status: 404, data: { message: 'No such person.' } };
  if (u.status !== 'invited') return bad('Only a pending invite can be resent.');
  u.invited_at = now.toISOString();
  return { status: 200, data: { ...u, invite_link: `/portal/accept-invite?token=inv_${u._id}` } };
}

/** Remove access: the person is signed out everywhere (portal/me answers 401) and can't sign in. */
export function removePortalUser(db: PortalDb, userId: string): Result {
  const u = db.portalUsers.find((x) => x._id === userId);
  if (!u) return { status: 404, data: { message: 'No such person.' } };
  u.status = 'removed';
  return { status: 200, data: u };
}
