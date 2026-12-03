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

/**
 * Changes to a month already Paid become adjustments; a Paid statement never changes. Each lands in `landsIn` (the
 * month the change happened, which never moves afterwards), else in `nextOpenMonth`.
 */
export function lateAdjustments(a: { paidMonths: Set<string>; changes: { month: string; line: StatementLine; landsIn?: string }[]; nextOpenMonth: string }): StatementLine[] {
  return a.changes
    .filter((c) => a.paidMonths.has(c.month))
    .map((c) => {
      const landsIn = c.landsIn ?? a.nextOpenMonth;
      return {
        ...c.line,
        kind: 'adjustment' as const,
        date: c.landsIn && c.line.date.startsWith(landsIn) ? c.line.date : `${landsIn}-01`,
        note: c.line.note ?? `Sale of ${c.line.date.slice(0, 10)} voided after the ${monthWords(c.month)} statement was paid`,
      };
    });
}

/** YYYY-MM-DD as seen in Lagos. */
export function lagosDayOf(date: string | Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).format(typeof date === 'string' ? new Date(date) : date);
}

/** The month after a YYYY-MM month. */
export function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

/** "November 2026". */
export function monthWords(month: string): string {
  return new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/**
 * A month that has ended owing less than nothing (a reversal with no sales against it) carries the amount into the
 * next month, so it is netted against what is paid next instead of being lost. Months are YYYY-MM keys.
 */
export function carryNegativeBalances(byMonth: Map<string, StatementLine[]>, currentMonth: string): void {
  const months = [...byMonth.keys()].sort();
  for (let i = 0; i < months.length; i++) {
    const month = months[i];
    if (month >= currentMonth) break;
    const owed = money((byMonth.get(month) ?? []).reduce((t, l) => t + l.payout, 0));
    if (owed >= 0) continue;
    const next = nextMonth(month);
    const carry = (payout: number, date: string, note: string): StatementLine => ({
      kind: 'adjustment', date, productId: '', productName: 'Balance carried', quantity: 0, unit: '',
      shelfPrice: 0, salesValue: 0, commissionPct: 0, commission: 0, payout, note,
    });
    byMonth.get(month)!.push(carry(-owed, `${month}-28`, `Carried to ${monthWords(next)}`));
    if (!byMonth.has(next)) { byMonth.set(next, []); months.splice(i + 1, 0, next); months.sort(); }
    byMonth.get(next)!.push(carry(owed, `${next}-01`, `Carried from ${monthWords(month)}`));
  }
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

/** The terms part of a supplier create or update body; nothing when the person may not set terms. */
export function partnerSupplierBody(terms: SupplierTerms, commissionPct?: number, canSetTerms = true): { terms?: SupplierTerms; commission_pct?: number } {
  if (!canSetTerms) return {};
  return terms === 'partner' ? { terms, commission_pct: commissionPct ?? DEFAULT_COMMISSION } : { terms: 'upfront' };
}

/** The list price of one unit as sold: by the carton at the carton price, by the kg (or base unit) at the base price. */
export function listUnitPriceForSaleUnit(item: { unitOfMeasure?: string; baseSellingPrice?: number; cartonPrice?: number }, saleUnit?: string): number {
  const unit = (saleUnit ?? '').toLowerCase();
  if (unit === 'carton' || unit === 'cartons') return item.cartonPrice ?? 0;
  if (unit) return item.baseSellingPrice ?? 0;
  return shelfUnitPrice(item);
}

/** "3.75 Kg, 3 Cartons": a statement's quantities summed per unit, decimals kept. */
export function unitsByUnit(lines: Pick<StatementLine, 'quantity' | 'unit'>[]): string {
  const by = new Map<string, number>();
  for (const l of lines) if (l.unit && l.quantity) by.set(l.unit, (by.get(l.unit) ?? 0) + l.quantity);
  return [...by.entries()].map(([u, n]) => `${Math.round(n * 100) / 100} ${u}`).join(', ');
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

/**
 * Margin shown for a product: our commission for a partner product (its 0 cost would otherwise show 100%),
 * else selling price less average cost, over selling price.
 */
export function productMarginPct(item: {
  partnerSupplierId?: string; commissionPct?: number; partnerCommissionPct?: number;
  avgUnitCost?: number; unitOfMeasure?: string; baseSellingPrice?: number; cartonPrice?: number;
}): number {
  const partner = partnerMarginPct(item, item.partnerCommissionPct);
  if (partner != null) return partner;
  const sell = shelfUnitPrice(item);
  return sell > 0 ? ((sell - (item.avgUnitCost ?? 0)) / sell) * 100 : 0;
}

/** A product's own commission is optional; when set it follows the partner rules. */
export function productCommissionError(pct: number | undefined | null): string | null {
  return pct == null || Number.isNaN(Number(pct)) ? null : commissionError(pct);
}

/** The partner part of a product create or update body; empty for products we own. */
export function partnerProductBody(
  partnerSupplierId: string | undefined,
  f: { commissionPct?: number; allowCredit?: boolean; compareWithSku?: string },
): Record<string, unknown> {
  if (!partnerSupplierId) return {};
  return {
    partner_supplier_id: partnerSupplierId,
    commission_pct: f.commissionPct ?? null,
    allow_credit: f.allowCredit === true,
    compare_with_sku: f.compareWithSku || null,
    avg_unit_cost: 0,
  };
}

export const RETURN_REASONS = ['Unsold', 'Expired', 'Damaged', 'Other'] as const;

type PartnerStockItem = {
  id: string; name: string; currentStock: number; unitOfMeasure?: string; baseSellingPrice?: number; cartonPrice?: number;
  partnerSupplierId?: string; partnerSupplierName?: string;
};

/** Body for receiving stock from a partner (no cost) or returning it to them; or why it can't be recorded. */
export function partnerStockMove(
  mode: 'receive' | 'return',
  item: PartnerStockItem,
  f: { quantity: number; expiryDate?: string; date?: string; reason?: string; notes?: string },
): { error: string } | { payload: Record<string, unknown> & { type: string; quantity: number } } {
  const qty = Math.round((Number(f.quantity) || 0) * 100) / 100;
  if (!(qty > 0)) return { error: 'Quantity must be more than 0.' };
  const base = {
    item_id: item.id,
    unit_cost: 0,
    unit_price: shelfUnitPrice(item),
    supplier: item.partnerSupplierName,
    supplier_id: item.partnerSupplierId,
  };
  if (mode === 'receive') {
    return { payload: { ...base, type: 'CONSIGNMENT_IN', quantity: qty, expiry_date: f.expiryDate || undefined, movement_date: f.date || undefined, notes: f.notes?.trim() || undefined } };
  }
  if (!f.reason) return { error: 'Choose why it is going back.' };
  if (qty > (Number(item.currentStock) || 0)) return { error: `Only ${item.currentStock} ${item.unitOfMeasure ?? 'units'} on hand to return.` };
  return { payload: { ...base, type: 'CONSIGNMENT_RETURN', quantity: -qty, reason: f.reason, movement_date: f.date || undefined, notes: f.notes?.trim() || undefined } };
}

/**
 * Stock value at cost and retail value count only stock we own (negative stock counts as none); partner stock is
 * the partner's until it sells, so it is shown apart at shelf price.
 */
export function stockValueSplit(items: (ShelfItem & { avgUnitCost?: number })[]): { cost: number; retail: number; partnerShelf: number } {
  let cost = 0;
  let retail = 0;
  for (const i of items) {
    if (i.partnerSupplierId) continue;
    const onHand = Math.max(0, Number(i.currentStock) || 0);
    cost += onHand * (i.avgUnitCost ?? 0);
    retail += onHand * shelfUnitPrice(i);
  }
  return { cost: money(cost), retail: money(retail), partnerShelf: partnerStockAtShelf(items) };
}

/**
 * The partner stock rules for a movement of one or more products: partner products are received, never purchased;
 * owned products can't be received from a partner; partner stock removed by an adjustment needs a reason, since it is
 * paid to the partner as a loss. Used by every stock form and the mock API.
 */
export function batchMoveError(
  type: string,
  rows: { item: { name: string; partnerSupplierId?: string }; quantity: number }[],
  reason?: string,
): string | null {
  const t = String(type).toUpperCase();
  for (const { item, quantity } of rows) {
    if (!quantity) continue;
    if (t === 'PURCHASE' && item.partnerSupplierId) return `${item.name} is a partner product. Receive it from the partner instead.`;
    if ((t === 'CONSIGNMENT_IN' || t === 'CONSIGNMENT_RETURN') && !item.partnerSupplierId) return `${item.name} is not a partner product.`;
    if (t === 'ADJUSTMENT' && item.partnerSupplierId && quantity < 0 && !reason?.trim()) return 'Give a reason: partner stock lost in our care is paid to the partner.';
  }
  return null;
}
