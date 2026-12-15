/**
 * Mock answers for products suppliers offer: the supplier's side (`portal/product-proposals`) and staff's review
 * (`product-proposals`). Rules come from lib/product-proposals.ts. A product exists only once an offer is accepted,
 * and a partner's price, commission rate and credit choice always come from the offer, never from the accept request.
 */
import type { ApiProduct, ApiSupplier } from '@/types/api';
import {
  acceptError, canSupplierEdit, changeRequestError, cleanDetails, commissionChangeEmail, decisionEmail, duplicateOfferError, proposalChanges,
  proposalErrors, staleError, toPortalProposal, type AcceptForm, type PortalProposal, type ProductProposal, type ProposalDetails, type ProposalStatus, type StaffProposal,
} from '../product-proposals';
import { effectiveCommission, lagosDayOf, type SupplierTerms } from '../partner-suppliers';
import { PRODUCT_CATEGORIES } from '../product-categories';
import type { PortalProduct } from '../portal-types';
import { portalProducts } from './portal';
import { alertEmails, type ProfileDb } from './supplier-profiles';

export type ProposalDb = ProfileDb & { proposals: ProductProposal[] };
type Result = { status: number; data: unknown };
type Versioned = { version?: number };

const bad = (message: string, errors?: unknown): Result => ({ status: 400, data: { message, ...(errors ? { errors } : {}) } });
const conflict = (message: string): Result => ({ status: 409, data: { message } });
const notFound: Result = { status: 404, data: { message: 'No such product offer.' } };
/** Random, so two open tabs never make the same id. */
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const refId = (v: unknown): string => (typeof v === 'string' ? v : (v as { _id?: string } | null)?._id ?? '');

const supplierOf = (db: ProposalDb, id: string) => db.suppliers.find((s) => s._id === id);
const termsOf = (s?: ApiSupplier): SupplierTerms => (s?.terms === 'partner' ? 'partner' : 'upfront');
const personOf = (db: ProposalDb, userId: string) => db.portalUsers.find((u) => u._id === userId)?.name ?? 'The supplier';

function alertStaff(db: ProposalDb, p: ProductProposal, at: string, again: boolean) {
  db.notifications.unshift({
    _id: uid('notif_offer'), type: 'supplier.product_offered',
    title: again ? `${p.supplierName} sent ${p.details.name} back` : `${p.supplierName} offered ${p.details.name}`,
    body: again ? 'They answered your change request. Review it again.' : 'Accept it, reject it or request changes.',
    link: `/suppliers?tab=reviews&proposal=${p.id}`, critical: false, readAt: null, createdAt: at,
  });
}

// ── The supplier's side ─────────────────────────────────────────────────────
/** Whether stock arrived on or after the day the offer was accepted. */
function delivered(db: ProposalDb, p: ProductProposal): boolean {
  const acceptedAt = p.history.findLast((h) => h.kind === 'accepted')?.at;
  if (!p.productId || !acceptedAt) return false;
  const sku = db.products.find((x) => x._id === p.productId)?.sku;
  const ids = new Set(db.products.filter((x) => x._id === p.productId || x.sku === sku).map((x) => x._id));
  const from = lagosDayOf(acceptedAt);
  return db.stockLogs.some((l) => ['PURCHASE', 'CONSIGNMENT_IN'].includes(String(l.type).toUpperCase())
    && ids.has(refId(l.item)) && (l.supplier_id ? l.supplier_id === p.supplierId : l.supplier === p.supplierName) && lagosDayOf(String(l.date)) >= from);
}

/**
 * The portal's product list: what `portalProducts` gives, less new products still waiting for a first delivery, which
 * stay in the offers list so each product is in one place. A product they already supplied before we matched it stays.
 */
export function stockedProducts(db: ProposalDb, supplierId: string): PortalProduct[] {
  const waiting = new Set(db.proposals
    .filter((p) => p.supplierId === supplierId && p.status === 'accepted' && !p.matched && !delivered(db, p))
    .map((p) => db.products.find((x) => x._id === p.productId)?.sku));
  return portalProducts(db, supplierId).filter((p) => !waiting.has(p.sku));
}

/** Uses how we work with them now, so a partner switched to pay up front no longer sees a commission rate. */
function portalView(db: ProposalDb, p: ProductProposal): PortalProposal {
  const terms = termsOf(supplierOf(db, p.supplierId));
  return {
    ...toPortalProposal({ ...p, terms }, p.status === 'accepted' && !delivered(db, p)),
    ...(canSupplierEdit(p.status) && terms !== p.terms ? { termsChanged: true as const } : {}),
  };
}

/** Their offers, newest first: withdrawn ones are gone, and delivered ones live in the Products list. */
export function portalProposals(db: ProposalDb, supplierId: string): PortalProposal[] {
  return db.proposals
    .filter((p) => p.supplierId === supplierId && p.status !== 'withdrawn')
    .map((p) => portalView(db, p))
    .filter((p) => p.status !== 'accepted' || p.awaitingDelivery)
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
}

export function submitProposal(db: ProposalDb, supplierId: string, userId: string, body: ProposalDetails, now: Date): Result {
  const s = supplierOf(db, supplierId);
  if (!s) return notFound;
  const terms = termsOf(s);
  const errors = proposalErrors(body, terms);
  if (Object.keys(errors).length) return bad(Object.values(errors)[0], errors);
  const details = cleanDetails(body, terms);
  const dup = duplicateOfferError(db.proposals.filter((p) => p.supplierId === supplierId), details.name);
  if (dup) return bad(dup, { name: dup });
  const at = now.toISOString();
  const p: ProductProposal = {
    id: uid('prop'), supplierId, supplierName: s.name, terms, status: 'waiting', version: 1, details, sentAt: at, updatedAt: at,
    history: [{ at, kind: 'sent', by: personOf(db, userId), byKind: 'supplier' }],
  };
  db.proposals.push(p);
  alertStaff(db, p, at, false);
  return { status: 200, data: portalView(db, p) };
}

const FINAL_FOR_SUPPLIER: Partial<Record<ProposalStatus, string>> = {
  accepted: 'Fudfarmer has already accepted this product.', rejected: 'Fudfarmer has already rejected this product.', withdrawn: 'This product was withdrawn.',
};

/** The supplier's own open offer at the version they have on screen, or why not. */
function openForSupplier(db: ProposalDb, supplierId: string, id: string, body: Versioned & { status?: ProposalStatus }): { p: ProductProposal } | { error: Result } {
  const p = db.proposals.find((x) => x.id === id && x.supplierId === supplierId);
  if (!p) return { error: notFound };
  if (!canSupplierEdit(p.status)) return { error: conflict(FINAL_FOR_SUPPLIER[p.status]!) };
  if (p.version !== body.version) return { error: conflict('This product changed since you opened it. Check the latest details.') };
  if (body.status === 'waiting' && p.status === 'changes') return { error: conflict('Fudfarmer asked for changes while you were editing. Read their note first.') };
  return { p };
}

/** Save a new version: an edit while waiting, or the answer to a change request, which goes back in the queue. */
function saveVersion(db: ProposalDb, p: ProductProposal, userId: string, details: ProposalDetails, terms: SupplierTerms, now: Date): Result {
  const at = now.toISOString();
  const answering = p.status === 'changes';
  const changes = proposalChanges(p.details, details, terms);
  p.details = details;
  p.terms = terms;
  p.version += 1;
  p.updatedAt = at;
  p.history = [...p.history, { at, kind: answering ? 'resubmitted' : 'edited', by: personOf(db, userId), byKind: 'supplier', ...(changes.length ? { changes } : {}) }];
  if (answering) {
    p.status = 'waiting';
    p.sentAt = at;
    delete p.reviewNote;
    delete p.suggestedCommission;
    alertStaff(db, p, at, true);
  }
  return { status: 200, data: portalView(db, p) };
}

export function updateProposal(
  db: ProposalDb, supplierId: string, userId: string, id: string, body: Versioned & { status?: ProposalStatus; details: ProposalDetails }, now: Date,
): Result {
  const open = openForSupplier(db, supplierId, id, body);
  if ('error' in open) return open.error;
  const terms = termsOf(supplierOf(db, supplierId));
  const errors = proposalErrors(body.details ?? {}, terms);
  if (Object.keys(errors).length) return bad(Object.values(errors)[0], errors);
  const details = cleanDetails(body.details, terms);
  const dup = duplicateOfferError(db.proposals.filter((p) => p.supplierId === supplierId), details.name, id);
  if (dup) return bad(dup, { name: dup });
  return saveVersion(db, open.p, userId, details, terms, now);
}

/** Take the commission rate staff suggested and send it back, changing nothing else. */
export function acceptSuggestedRate(db: ProposalDb, supplierId: string, userId: string, id: string, body: Versioned, now: Date): Result {
  const open = openForSupplier(db, supplierId, id, body);
  if ('error' in open) return open.error;
  const { p } = open;
  if (p.status !== 'changes' || p.suggestedCommission == null || termsOf(supplierOf(db, supplierId)) !== 'partner') return conflict('There is no suggested commission rate to accept.');
  // Their price was what they charge us; it must not become a shelf price without their say.
  if (p.terms !== 'partner') return conflict('You are now a partner. Edit the product to give its shelf price.');
  return updateProposal(db, supplierId, userId, id, { version: p.version, details: { ...p.details, commissionPct: p.suggestedCommission } }, now);
}

export function withdrawProposal(db: ProposalDb, supplierId: string, userId: string, id: string, body: Versioned, now: Date): Result {
  const open = openForSupplier(db, supplierId, id, body);
  if ('error' in open) return open.error;
  const { p } = open;
  const at = now.toISOString();
  p.status = 'withdrawn';
  p.updatedAt = at;
  p.history = [...p.history, { at, kind: 'withdrawn', by: personOf(db, userId), byKind: 'supplier' }];
  return { status: 200, data: { id: p.id } };
}

// ── Staff's side ────────────────────────────────────────────────────────────
/** Oldest first, since whoever has waited longest is reviewed first. */
export function staffProposals(db: ProposalDb, f: { status?: string | null; supplierId?: string | null }): StaffProposal[] {
  return db.proposals
    .filter((p) => (!f.status || p.status === f.status) && (!f.supplierId || p.supplierId === f.supplierId))
    .sort((a, b) => a.sentAt.localeCompare(b.sentAt))
    .map((p) => {
      const s = supplierOf(db, p.supplierId);
      return { ...p, supplierTerms: termsOf(s), supplierActive: s?.is_active !== false };
    });
}

/** An offer staff can still decide on, at the version they looked at. */
function openForStaff(db: ProposalDb, id: string, body: Versioned): { p: ProductProposal; s: ApiSupplier } | { error: Result } {
  const p = db.proposals.find((x) => x.id === id);
  const s = p && supplierOf(db, p.supplierId);
  if (!p || !s) return { error: notFound };
  if (p.status === 'withdrawn') return { error: conflict(`${p.supplierName} withdrew this product.`) };
  if (p.status === 'accepted' || p.status === 'rejected') return { error: conflict(`This product has already been ${p.status}.`) };
  if (p.status === 'changes') return { error: conflict(`${p.supplierName} has not answered your change request yet.`) };
  const stale = staleError(p, body.version);
  return stale ? { error: conflict(stale) } : { p, s };
}

function tellSupplier(db: ProposalDb, s: ApiSupplier, mail: Omit<Parameters<typeof decisionEmail>[0], 'to'>, at: string) {
  db.sentEmails.unshift({ ...decisionEmail({ ...mail, to: alertEmails(db, s) }), at });
}

export type AcceptBody = Versioned & AcceptForm & { name?: string; category?: string; imageUrl?: string | null; minStock?: number; compareWithSku?: string };

function nextSku(db: ProposalDb, category: string): string {
  const prefix = `${category.slice(0, 3).toUpperCase()}-S`;
  const used = new Set(db.products.map((p) => p.sku));
  let n = 10;
  while (used.has(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
}

/** The stock record an accepted offer becomes: no stock yet, and for a partner exactly the terms they offered. */
function productFrom(db: ProposalDb, p: ProductProposal, s: ApiSupplier, b: AcceptBody, at: string): ApiProduct {
  const d = p.details;
  const partner = p.terms === 'partner';
  const carton = d.unit === 'Cartons';
  const price = partner ? d.price : b.sellingPrice!;
  const kgPrice = partner ? d.kgPrice : b.sellingKgPrice;
  const category = b.category && (PRODUCT_CATEGORIES as readonly string[]).includes(b.category) ? b.category : d.category;
  const hub = db.hubs.find((h) => h._id === b.hubId)!;
  return {
    _id: uid('prod'), sku: nextSku(db, category), name: b.name?.trim() || d.name, category, unit_of_measure: d.unit,
    min_stock_level: Number(b.minStock) > 0 ? Number(b.minStock) : 0, current_stock: 0, avg_unit_cost: 0,
    base_selling_price: carton ? kgPrice! : price, ...(carton ? { carton_price: price, carton_weight: d.cartonWeight } : {}),
    image_url: b.imageUrl === undefined ? d.imageUrl : b.imageUrl ?? undefined, last_stock_update: at, hub: { _id: hub._id, hub_name: hub.hub_name }, is_active: true,
    supplier: s.name, supplier_id: s._id, price_history: [{ date: at, cost: 0, price }],
    ...(partner ? {
      partner_supplier_id: s._id, partner_supplier_name: s.name, commission_pct: d.commissionPct, allow_credit: d.allowCredit === true,
      compare_with_sku: b.compareWithSku || undefined,
    } : {}),
  };
}

export function acceptProposal(db: ProposalDb, id: string, body: AcceptBody, by: { name: string }, now: Date): Result {
  const open = openForStaff(db, id, body);
  if ('error' in open) return open.error;
  const { p, s } = open;
  if (s.is_active === false) return conflict(`${s.name} is deactivated. Reactivate them first.`);
  const terms = termsOf(s);
  if (terms !== p.terms) {
    return conflict(terms === 'upfront'
      ? `${s.name} is now pay up front. Request changes so they can give the right price.`
      : `${s.name} is now a partner. Request changes so they can give a shelf price and commission rate.`);
  }
  const err = acceptError(terms, p.details.unit, body);
  if (err) return bad(err);
  const at = now.toISOString();
  let product: ApiProduct | undefined;
  if (body.existingProductId) {
    product = db.products.find((x) => x._id === body.existingProductId && !x.partner_supplier_id && x.is_active !== false);
    if (!product) return bad('Choose a product we own.');
    p.matched = true;
  } else {
    if (!db.hubs.some((h) => h._id === body.hubId)) return bad('Choose a location.');
    product = productFrom(db, p, s, body, at);
    db.products.push(product);
    if (terms === 'upfront') p.sellingPrice = body.sellingPrice;
  }
  p.productId = product._id;
  p.productName = product.name;
  p.status = 'accepted';
  p.updatedAt = at;
  p.history = [...p.history, { at, kind: 'accepted', by: by.name, byKind: 'staff' }];
  tellSupplier(db, s, { decision: 'accepted', productName: p.details.name, terms, price: p.details.price, commissionPct: p.details.commissionPct }, at);
  return { status: 200, data: p };
}

export function requestProposalChanges(db: ProposalDb, id: string, body: Versioned & { note?: string; suggestedCommission?: number }, by: { name: string }, now: Date): Result {
  const open = openForStaff(db, id, body);
  if ('error' in open) return open.error;
  const { p, s } = open;
  const terms = termsOf(s);
  const err = changeRequestError(body, terms, p.details.commissionPct);
  if (err) return bad(err);
  const at = now.toISOString();
  const note = body.note!.trim();
  const suggested = body.suggestedCommission != null ? { suggestedCommission: body.suggestedCommission } : {};
  Object.assign(p, { status: 'changes', reviewNote: note, reviewedDetails: { ...p.details }, updatedAt: at, ...suggested });
  p.history = [...p.history, { at, kind: 'changes', by: by.name, byKind: 'staff', note, ...suggested }];
  tellSupplier(db, s, { decision: 'changes', productName: p.details.name, terms, note, ...suggested }, at);
  return { status: 200, data: p };
}

export function rejectProposal(db: ProposalDb, id: string, body: Versioned & { reason?: string }, by: { name: string }, now: Date): Result {
  const open = openForStaff(db, id, body);
  if ('error' in open) return open.error;
  const { p, s } = open;
  const note = body.reason?.trim();
  if (!note) return bad('Give a reason. The supplier sees it.');
  const at = now.toISOString();
  Object.assign(p, { status: 'rejected', reviewNote: note, updatedAt: at });
  p.history = [...p.history, { at, kind: 'rejected', by: by.name, byKind: 'staff', note }];
  tellSupplier(db, s, { decision: 'rejected', productName: p.details.name, terms: termsOf(s), note }, at);
  return { status: 200, data: p };
}

/** Staff changed a live product's commission rate: keep it, and tell the partner the old and new rates. */
export function recordCommissionChange(db: ProposalDb, productId: string, newPct: number, now: Date): void {
  const p = db.products.find((x) => x._id === productId);
  const s = p?.partner_supplier_id ? supplierOf(db, p.partner_supplier_id) : undefined;
  if (!p || !s) return;
  const oldPct = effectiveCommission({ commissionPct: p.commission_pct }, { commissionPct: s.commission_pct });
  if (oldPct === newPct) return;
  p.commission_pct = newPct;
  db.sentEmails.unshift({ ...commissionChangeEmail({ to: alertEmails(db, s), productName: p.name, oldPct, newPct }), at: now.toISOString() });
}
