/**
 * Products suppliers offer in their portal, and how Fudfarmer answers: accept, reject or request changes. A proposal is
 * its own record, so nothing unaccepted reaches stock, sales or reports; the product is created on acceptance. A
 * partner's commission rate is agreed per product here before it goes live. Pure so `npm test` can load it.
 * Design: docs/superpowers/specs/2026-12-15-supplier-product-proposals-design.md
 */
import { commissionError, partnerPayout, type SupplierTerms } from './partner-suppliers';
import { PRODUCT_CATEGORIES } from './product-categories';

export const PROPOSAL_UNITS: readonly string[] = ['Cartons', 'Units', 'Kg', 'Liters', 'ml'];

export type ProposalStatus = 'waiting' | 'changes' | 'accepted' | 'rejected' | 'withdrawn';
export const PROPOSAL_STATUS_LABEL: Record<ProposalStatus, string> = {
  waiting: 'Waiting for review', changes: 'Changes requested', accepted: 'Accepted', rejected: 'Rejected', withdrawn: 'Withdrawn',
};

export type ProposalDetails = {
  name: string;
  category: string;
  unit: string;
  /** Kg in one carton; Cartons only. */
  cartonWeight?: number;
  /** Per unit, or per carton for Cartons: the shelf price (partners), or what they charge us (pay up front). */
  price: number;
  /** Partners, Cartons only: the shelf price per kg, for sales by the kg. */
  kgPrice?: number;
  /** Partners only: our share of each sale of this product. */
  commissionPct?: number;
  /** Partners only: they agree this product may be sold on credit. */
  allowCredit?: boolean;
  /** How many units they can supply a month. */
  monthlySupply?: number;
  imageUrl?: string;
  supplierNote?: string;
};

export type ProposalChange = { label: string; from: string; to: string };
export type ProposalEventKind = 'sent' | 'edited' | 'resubmitted' | 'changes' | 'accepted' | 'rejected' | 'withdrawn';
export type ProposalEvent = {
  at: string;
  kind: ProposalEventKind;
  by: string;
  byKind: 'supplier' | 'staff';
  note?: string;
  suggestedCommission?: number;
  changes?: ProposalChange[];
};

/** A proposal as staff see it. */
export type ProductProposal = {
  id: string;
  supplierId: string;
  supplierName: string;
  /** How we worked with the supplier when this version was sent. */
  terms: SupplierTerms;
  status: ProposalStatus;
  /** Goes up with every supplier save; a decision names the version it was made on. */
  version: number;
  details: ProposalDetails;
  /** What staff last asked to change, so the resubmitted version can be compared with it. */
  reviewedDetails?: ProposalDetails;
  reviewNote?: string;
  suggestedCommission?: number;
  sentAt: string;
  updatedAt: string;
  history: ProposalEvent[];
  /** Once accepted: the product created, or the one it was matched to. */
  productId?: string;
  productName?: string;
  matched?: boolean;
  /** Pay up front: what we sell it at. Never shown to the supplier. */
  sellingPrice?: number;
};

/** A proposal in staff's list, with how we work with the supplier now, which may have changed since they sent it. */
export type StaffProposal = ProductProposal & { supplierTerms: SupplierTerms; supplierActive: boolean };

/** A proposal as its supplier sees it: no staff names, no selling price, no matched product. */
export type PortalProposal = Pick<ProductProposal, 'id' | 'status' | 'version' | 'details' | 'reviewNote' | 'suggestedCommission' | 'sentAt' | 'updatedAt'> & {
  history: ProposalEvent[];
  /** Accepted, and nothing delivered since. */
  awaitingDelivery: boolean;
  /** They switched between partner and pay up front since sending it, so its price means something else now. */
  termsChanged?: true;
};

const money = (n: number) => Math.round(n * 100) / 100;
const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const naira = (n?: number) => (n == null ? 'Not given' : `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`);
const isCartons = (unit: string) => unit === 'Cartons';
const nameKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const isOpen = (s: ProposalStatus) => s === 'waiting' || s === 'changes';

export const canSupplierEdit = isOpen;

/** Every missing or invalid field, with the message to show beside it. */
export function proposalErrors(d: Partial<ProposalDetails>, terms: SupplierTerms): Partial<Record<keyof ProposalDetails, string>> {
  const e: Partial<Record<keyof ProposalDetails, string>> = {};
  const partner = terms === 'partner';
  if (!String(d.name ?? '').trim()) e.name = 'Enter the product name.';
  if (!(PRODUCT_CATEGORIES as readonly string[]).includes(d.category ?? '')) e.category = 'Choose a category.';
  if (!PROPOSAL_UNITS.includes(d.unit ?? '')) e.unit = 'Choose a unit.';
  if (!positive(d.price)) e.price = partner ? 'Enter the shelf price.' : 'Enter your price.';
  if (isCartons(d.unit ?? '')) {
    if (!positive(d.cartonWeight)) e.cartonWeight = 'Enter the carton weight.';
    if (partner && !positive(d.kgPrice)) e.kgPrice = 'Enter the shelf price per kg.';
  }
  if (partner) {
    const err = commissionError(d.commissionPct);
    if (err) e.commissionPct = err;
  }
  if (d.monthlySupply != null && !(Number.isFinite(d.monthlySupply) && d.monthlySupply >= 0)) e.monthlySupply = 'Enter a number of 0 or more.';
  return e;
}

/** Only the fields that belong to this kind of supplier and unit, trimmed and rounded. */
export function cleanDetails(d: ProposalDetails, terms: SupplierTerms): ProposalDetails {
  const partner = terms === 'partner';
  const carton = isCartons(d.unit);
  const note = d.supplierNote?.trim();
  return {
    name: String(d.name ?? '').trim().replace(/\s+/g, ' '),
    category: d.category,
    unit: d.unit,
    price: money(d.price),
    ...(carton && d.cartonWeight != null ? { cartonWeight: money(d.cartonWeight) } : {}),
    ...(carton && partner && d.kgPrice != null ? { kgPrice: money(d.kgPrice) } : {}),
    ...(partner ? { commissionPct: d.commissionPct, allowCredit: d.allowCredit === true } : {}),
    ...(d.monthlySupply != null ? { monthlySupply: d.monthlySupply } : {}),
    ...(d.imageUrl ? { imageUrl: d.imageUrl } : {}),
    ...(note ? { supplierNote: note } : {}),
  };
}

/** What the partner earns and what we keep on one unit; always adds up to the price. */
export function commissionSplit(price: number, pct: number): { earns: number; keeps: number } {
  const earns = partnerPayout({ listUnitPrice: price, quantity: 1, commissionPct: pct });
  return { earns, keeps: money(price - earns) };
}

/** What a partner's offer is missing before the split can be shown. */
export function canSplit(d: Partial<ProposalDetails>): d is ProposalDetails & { commissionPct: number } {
  return positive(d.price) && !commissionError(d.commissionPct);
}

/** What changed between two versions, in words. */
export function proposalChanges(before: ProposalDetails, after: ProposalDetails, terms: SupplierTerms): ProposalChange[] {
  const out: ProposalChange[] = [];
  const add = (label: string, from: string, to: string) => { if (from !== to) out.push({ label, from, to }); };
  const pct = (n?: number) => (n == null ? 'Not given' : `${n}%`);
  const num = (n: number | undefined, unit = '') => (n == null ? 'Not given' : `${n.toLocaleString('en-NG')}${unit}`);
  add('Product name', before.name, after.name);
  add('Category', before.category, after.category);
  add('Unit', before.unit, after.unit);
  add('Carton weight', num(before.cartonWeight, ' kg'), num(after.cartonWeight, ' kg'));
  add(terms === 'partner' ? 'Shelf price' : 'Price to Fudfarmer', naira(before.price), naira(after.price));
  if (terms === 'partner') {
    add('Shelf price per kg', naira(before.kgPrice), naira(after.kgPrice));
    add('Commission rate', pct(before.commissionPct), pct(after.commissionPct));
    add('Credit sales', before.allowCredit ? 'Agreed' : 'Not agreed', after.allowCredit ? 'Agreed' : 'Not agreed');
  }
  add('Monthly supply', num(before.monthlySupply), num(after.monthlySupply));
  if (before.imageUrl !== after.imageUrl) out.push({ label: 'Photo', from: before.imageUrl ? 'Earlier photo' : 'None', to: !after.imageUrl ? 'Removed' : before.imageUrl ? 'Replaced' : 'Added' });
  add('Note', before.supplierNote ?? 'None', after.supplierNote ?? 'None');
  return out;
}

/** A supplier can't have two open offers of the same product. */
export function duplicateOfferError(list: Pick<ProductProposal, 'id' | 'status' | 'details'>[], name: string, exceptId?: string): string | null {
  const key = nameKey(name);
  return list.some((p) => p.id !== exceptId && isOpen(p.status) && nameKey(p.details.name) === key) ? "You've already offered this product." : null;
}

/** Requesting changes needs a note; a partner can also be sent a commission rate to agree to. */
export function changeRequestError(f: { note?: string; suggestedCommission?: number }, terms: SupplierTerms, current: number | undefined): string | null {
  if (!f.note?.trim()) return 'Say what needs to change.';
  if (f.suggestedCommission == null) return null;
  if (terms !== 'partner') return 'Only partners have a commission rate.';
  const err = commissionError(f.suggestedCommission);
  if (err) return err;
  return f.suggestedCommission === current ? `They already offer ${current}%.` : null;
}

export type AcceptForm = { hubId?: string; sellingPrice?: number; sellingKgPrice?: number; existingProductId?: string };

/** What accepting still needs. The price, rate and unit offered can't be changed here: request changes instead. */
export function acceptError(terms: SupplierTerms, unit: string, f: AcceptForm): string | null {
  if (f.existingProductId) return terms === 'partner' ? "A partner's product can't be matched to one we own." : null;
  if (!f.hubId) return 'Choose a location.';
  if (terms === 'partner') return null;
  if (!positive(f.sellingPrice)) return 'Enter our selling price.';
  if (isCartons(unit) && !positive(f.sellingKgPrice)) return 'Enter our selling price per kg.';
  return null;
}

/** A decision made on a version the supplier has since replaced. */
export function staleError(p: Pick<ProductProposal, 'version' | 'supplierName'>, version: number | undefined): string | null {
  return p.version === version ? null : `${p.supplierName} changed this product since you opened it. Check the new details.`;
}

/** Colour asks for attention from whoever has to act next. */
export function proposalTone(status: ProposalStatus, side: 'staff' | 'supplier'): 'neutral' | 'good' | 'warning' | 'danger' {
  if (status === 'accepted') return 'good';
  if (status === 'rejected') return 'danger';
  if (status === 'waiting') return side === 'staff' ? 'warning' : 'neutral';
  if (status === 'changes') return side === 'supplier' ? 'warning' : 'neutral';
  return 'neutral';
}

/** The supplier's view, built field by field so nothing internal can slip in. */
export function toPortalProposal(p: ProductProposal, awaitingDelivery: boolean): PortalProposal {
  const partner = p.terms === 'partner';
  const changesFor = (list?: ProposalChange[]) => (partner ? list : list?.filter((c) => c.label !== 'Commission rate'));
  return {
    id: p.id,
    status: p.status,
    version: p.version,
    details: cleanDetails(p.details, p.terms),
    sentAt: p.sentAt,
    updatedAt: p.updatedAt,
    ...(p.reviewNote ? { reviewNote: p.reviewNote } : {}),
    ...(partner && p.suggestedCommission != null ? { suggestedCommission: p.suggestedCommission } : {}),
    history: p.history.map((h) => ({
      at: h.at,
      kind: h.kind,
      by: h.byKind === 'staff' ? 'Fudfarmer' : h.by,
      byKind: h.byKind,
      ...(h.note ? { note: h.note } : {}),
      ...(partner && h.suggestedCommission != null ? { suggestedCommission: h.suggestedCommission } : {}),
      ...(h.changes?.length ? { changes: changesFor(h.changes) } : {}),
    })),
    awaitingDelivery: p.status === 'accepted' && awaitingDelivery,
  };
}

type Mail = { to: string[]; subject: string; lines: string[] };

/** The email a supplier gets for each decision. */
export function decisionEmail(a: {
  to: string[]; decision: 'accepted' | 'changes' | 'rejected'; productName: string; terms: SupplierTerms;
  price?: number; commissionPct?: number; note?: string; suggestedCommission?: number;
}): Mail {
  if (a.decision === 'accepted') {
    return {
      to: a.to,
      subject: `${a.productName} was accepted`,
      lines: [
        a.terms === 'partner'
          ? `Fudfarmer will stock ${a.productName} at a shelf price of ${naira(a.price)} and a commission rate of ${a.commissionPct}%.`
          : `Fudfarmer accepted ${a.productName} at your price of ${naira(a.price)}.`,
        'We will be in touch about the first delivery.',
      ],
    };
  }
  if (a.decision === 'changes') {
    return {
      to: a.to,
      subject: `Changes requested: ${a.productName}`,
      lines: [
        `Fudfarmer would like some changes to ${a.productName} before stocking it.`,
        ...(a.note ? [a.note] : []),
        ...(a.terms === 'partner' && a.suggestedCommission != null ? [`Suggested commission rate: ${a.suggestedCommission}%`] : []),
        'Open Products in your supplier portal to answer.',
      ],
    };
  }
  return {
    to: a.to,
    subject: `${a.productName} was not accepted`,
    lines: [`Fudfarmer will not be stocking ${a.productName} for now.`, ...(a.note ? [a.note] : []), 'You can offer it again as a new product.'],
  };
}

/** The email a partner gets when staff change the commission rate of a live product. */
export function commissionChangeEmail(a: { to: string[]; productName: string; oldPct: number; newPct: number }): Mail {
  return {
    to: a.to,
    subject: `Commission rate changed: ${a.productName}`,
    lines: [
      `The commission rate on ${a.productName} changed from ${a.oldPct}% to ${a.newPct}%.`,
      'It applies to sales from now on. Earlier sales keep the rate they were sold at.',
      'If you did not agree to this, contact Fudfarmer.',
    ],
  };
}
