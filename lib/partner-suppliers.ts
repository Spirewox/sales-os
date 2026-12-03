/**
 * Partner suppliers: suppliers who stock our shelves at their own shelf price, who we pay monthly for what sold,
 * less our commission. Every rule about partners lives here so screens and the mock API agree.
 * Plain strings only (no imports from `@/types`) so `node --test` can load it.
 * Design: docs/superpowers/specs/2026-12-03-supplier-partners-design.md
 */

export type SupplierTerms = 'upfront' | 'partner';

export const SUPPLIER_TERMS_LABEL: Record<SupplierTerms, string> = { upfront: 'Pay up front', partner: 'Partner' };
export const DEFAULT_COMMISSION = 15;
export const MIN_COMMISSION = 15;
export const MAX_COMMISSION = 100;

const money = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export function commissionError(pct: number | undefined | null): string | null {
  if (pct == null || Number.isNaN(Number(pct))) return 'Enter a commission rate.';
  if (pct < MIN_COMMISSION) return `Commission must be at least ${MIN_COMMISSION}%.`;
  if (pct > MAX_COMMISSION) return `Commission cannot be more than ${MAX_COMMISSION}%.`;
  return null;
}

/** The product's own rate when it has one, else the partner's, else the default. */
export function effectiveCommission(product: { commissionPct?: number }, supplier: { commissionPct?: number }): number {
  return product.commissionPct ?? supplier.commissionPct ?? DEFAULT_COMMISSION;
}

/** What we owe for a sale line: the list price for the unit sold times quantity, less commission. */
export function partnerPayout(a: { listUnitPrice: number; quantity: number; commissionPct: number }): number {
  return money(money(a.listUnitPrice * a.quantity) * (1 - a.commissionPct / 100));
}

/** Any payment mode but Full Payment is credit. */
export function partnerCreditError(
  lines: { productName: string; partnerName?: string; isPartner: boolean; allowCredit?: boolean }[],
  paymentMode: string,
): string | null {
  if (!paymentMode || paymentMode === 'Full Payment') return null;
  const blocked = lines.find((l) => l.isPartner && !l.allowCredit);
  if (!blocked) return null;
  return `${blocked.partnerName || 'The partner'} has not agreed to credit sales for ${blocked.productName}. Take full payment or remove it.`;
}

/** A product switches between owned and partner only with nothing on hand at any location. */
export function canChangeProductKind(records: { currentStock: number }[]): boolean {
  return records.every((r) => (Number(r.currentStock) || 0) === 0);
}

/** YYYY-MM as seen in Lagos. */
export function statementMonth(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date.length === 10 ? `${date}T12:00:00Z` : date) : date;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit' }).format(d).slice(0, 7);
}

export type StatementLine = {
  kind: 'sale' | 'loss' | 'adjustment';
  date: string;
  saleId?: string;
  productId: string;
  productName: string;
  quantity: number;
  unit: string;
  shelfPrice: number;
  salesValue: number;
  commissionPct: number;
  commission: number;
  payout: number;
  location?: string;
  flag?: 'credit_without_consent';
  note?: string;
};

export type StatementPayment = { id: string; amount: number; paidOn: string; reference: string; note?: string; recordedBy?: string };

export type StatementStatus = 'Open' | 'Due' | 'Part paid' | 'Paid';

export type Statement = {
  month: string;
  status: StatementStatus;
  lines: StatementLine[];
  units: number;
  salesValue: number;
  commission: number;
  owed: number;
  paid: number;
  balance: number;
};

export function buildStatement(a: { month: string; lines: StatementLine[]; payments: StatementPayment[]; today: string }): Statement & { payments: StatementPayment[] } {
  const sum = (f: (l: StatementLine) => number) => money(a.lines.reduce((t, l) => t + f(l), 0));
  const owed = sum((l) => l.payout);
  const paid = money(a.payments.reduce((t, p) => t + p.amount, 0));
  const balance = money(owed - paid);
  let status: StatementStatus;
  if (a.month >= statementMonth(a.today)) status = 'Open';
  else if (owed <= 0 || paid >= owed) status = 'Paid';
  else if (paid > 0) status = 'Part paid';
  else status = 'Due';
  return {
    month: a.month,
    status,
    lines: [...a.lines].sort((x, y) => x.date.localeCompare(y.date)),
    units: sum((l) => l.quantity),
    salesValue: sum((l) => l.salesValue),
    commission: sum((l) => l.commission),
    owed,
    paid,
    balance,
    payments: a.payments,
  };
}

/** Changes that land in a month already Paid move to the next open month as adjustments; a Paid statement never changes. */
export function lateAdjustments(a: { paidMonths: Set<string>; changes: { month: string; line: StatementLine }[]; nextOpenMonth: string }): StatementLine[] {
  return a.changes
    .filter((c) => a.paidMonths.has(c.month))
    .map((c) => ({
      ...c.line,
      kind: 'adjustment' as const,
      date: `${a.nextOpenMonth}-01`,
      note: c.line.note ?? `Change to a sale of ${c.line.date}, after the ${c.month} statement was paid`,
    }));
}

export function owedToPartners(statements: { status: StatementStatus; balance: number }[]): number {
  return money(statements.filter((s) => s.status === 'Due' || s.status === 'Part paid').reduce((t, s) => t + s.balance, 0));
}

type ShelfItem = { currentStock: number; partnerSupplierId?: string; unitOfMeasure?: string; baseSellingPrice?: number; cartonPrice?: number };

/** Shelf price per stock unit: carton products sell by the carton. */
export function shelfUnitPrice(item: Pick<ShelfItem, 'unitOfMeasure' | 'baseSellingPrice' | 'cartonPrice'>): number {
  if (item.unitOfMeasure === 'Cartons' && item.cartonPrice != null && item.cartonPrice > 0) return item.cartonPrice;
  return item.baseSellingPrice ?? 0;
}

export function partnerStockAtShelf(items: ShelfItem[]): number {
  return money(items.filter((i) => i.partnerSupplierId).reduce((t, i) => t + Math.max(0, Number(i.currentStock) || 0) * shelfUnitPrice(i), 0));
}

/** Margin on a partner product is our commission; null for products we own. */
export function partnerMarginPct(item: { partnerSupplierId?: string; commissionPct?: number }, supplierCommission?: number): number | null {
  if (!item.partnerSupplierId) return null;
  return effectiveCommission(item, { commissionPct: supplierCommission });
}

/** The terms part of a supplier create or update body. */
export function partnerSupplierBody(terms: SupplierTerms, commissionPct?: number): { terms: SupplierTerms; commission_pct?: number } {
  return terms === 'partner' ? { terms, commission_pct: commissionPct ?? DEFAULT_COMMISSION } : { terms: 'upfront' };
}

/** "Partner · 15%" or "Pay up front". */
export function supplierTermsLabel(s: { terms?: SupplierTerms; commissionPct?: number }): string {
  return s.terms === 'partner' ? `Partner · ${s.commissionPct ?? DEFAULT_COMMISSION}%` : SUPPLIER_TERMS_LABEL.upfront;
}

export const PARTNER_MOVEMENT_LABEL: Record<string, string> = {
  CONSIGNMENT_IN: 'Received from partner',
  CONSIGNMENT_RETURN: 'Returned to partner',
};

/** Display name for a movement type; other types pass through. */
export function movementLabel(type: string): string {
  return PARTNER_MOVEMENT_LABEL[String(type).toUpperCase()] ?? type;
}
