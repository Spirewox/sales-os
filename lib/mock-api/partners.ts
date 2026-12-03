/**
 * Mock answers for partner suppliers: saving suppliers with terms, refusing stock moves and sales that break the
 * partner rules, and building monthly statements from the in-memory sales and stock logs. Kept apart from handler.ts
 * (which reaches runtime enums) so `npm test` can load it. Rules come from lib/partner-suppliers.ts.
 */
import type { ApiProduct, ApiSale, ApiStockLog, ApiSupplier } from '@/types/api';
import {
  batchMoveError, buildStatement, carryNegativeBalances, commissionError, lagosDayOf, lateAdjustments, partnerCreditError, shelfUnitPrice, statementMonth,
  type Statement, type StatementLine, type StatementPayment,
} from '../partner-suppliers';

type Result = { status: number; data: unknown };
const bad = (message: string): Result => ({ status: 400, data: { message } });
const money = (n: number) => Math.round(n * 100) / 100;
const refId = (v: unknown): string => (typeof v === 'string' ? v : (v as { _id?: string } | null)?._id ?? '');

/** Payments recorded against statements: supplier id → month → payments. */
export type StatementPayments = Record<string, Record<string, StatementPayment[]>>;

export type PartnerDb = {
  suppliers: ApiSupplier[];
  products: ApiProduct[];
  sales: ApiSale[];
  stockLogs: ApiStockLog[];
  statementPayments: StatementPayments;
};

/** POST suppliers (id null) or PATCH suppliers/:id, keeping terms and commission. */
export function saveSupplier(list: ApiSupplier[], id: string | null, body: Record<string, unknown>, newId: () => string): Result {
  const terms = body.terms === 'partner' ? 'partner' : body.terms === 'upfront' ? 'upfront' : undefined;
  const existing = id ? list.find((s) => s._id === id) : undefined;
  if (id && !existing) return { status: 404, data: { message: 'Supplier not found.' } };
  const finalTerms = terms ?? existing?.terms ?? 'upfront';
  // Commission is set on each partner product, never on the supplier.
  const rest = { ...body };
  delete rest.hub_id;
  delete rest.commission_pct;
  if (existing) {
    Object.assign(existing, rest, { terms: finalTerms, commission_pct: undefined });
    return { status: 200, data: existing };
  }
  const n = list.length + 1;
  const created = { is_active: true, code: `SUP-${String(n).padStart(3, '0')}`, createdAt: new Date().toISOString(), ...rest, _id: newId(), terms: finalTerms } as ApiSupplier;
  list.push(created);
  return { status: 200, data: created };
}

const isPartnerProduct = (p?: ApiProduct) => !!p?.partner_supplier_id;

/** POST inventory, PATCH inventory/:id: a partner product needs its own commission of 15% or more. */
export function checkProductCommission(body: { partner_supplier_id?: string | null; commission_pct?: number | null; name?: string }): string | null {
  if (!body.partner_supplier_id) return null;
  return commissionError(body.commission_pct == null ? undefined : Number(body.commission_pct));
}

/** POST inventory/stock-logs and POST inventory/batch: the partner rules a movement must follow. */
export function checkStockMove(
  products: ApiProduct[],
  body: { item_id?: string; type?: string; quantity?: number; reason?: string; notes?: string; updates?: { item_id?: string; quantity?: number }[] },
): string | null {
  const moves = body.updates ?? [{ item_id: body.item_id, quantity: body.quantity }];
  const rows = moves.flatMap((m) => {
    const p = products.find((x) => x._id === m.item_id);
    return p ? [{ item: { name: p.name, partnerSupplierId: p.partner_supplier_id }, quantity: Number(m.quantity) || 0 }] : [];
  });
  return batchMoveError(String(body.type ?? ''), rows, body.reason ?? body.notes);
}

/** POST sales: refuse credit on partner products the partner hasn't agreed to sell on credit. */
export function checkSale(products: ApiProduct[], suppliers: ApiSupplier[], body: { payment_mode?: string; item?: { product_id?: string }; items?: { product_id?: string }[] }): string | null {
  const ids = [body.item?.product_id, ...(body.items ?? []).map((i) => i.product_id)].filter(Boolean) as string[];
  const lines = ids.map((id) => {
    const p = products.find((x) => x._id === id);
    return {
      productName: p?.name ?? '',
      partnerName: suppliers.find((s) => s._id === p?.partner_supplier_id)?.name,
      isPartner: isPartnerProduct(p),
      allowCredit: p?.allow_credit === true,
    };
  });
  return partnerCreditError(lines, body.payment_mode ?? 'Full Payment');
}

function saleLine(s: ApiSale, sign = 1): StatementLine | null {
  const item = s.item ?? s.items?.[0];
  if (!item?.partner_supplier_id) return null;
  const qty = item.quantity * sign;
  const shelf = item.unit_price ?? 0;
  const salesValue = money(shelf * qty);
  const payout = money((item.partner_payout ?? 0) * sign);
  return {
    kind: 'sale', date: s.date, saleId: s._id, productId: item.product_id ?? '', productName: item.product_name ?? '',
    quantity: qty, unit: item.unit ?? '', shelfPrice: shelf, salesValue, commissionPct: item.commission_pct ?? 0,
    commission: money(salesValue - payout), payout, location: s.hub_name,
    flag: item.credit_without_consent ? 'credit_without_consent' : undefined,
  };
}

function lossLine(l: ApiStockLog, product: ApiProduct, pct: number): StatementLine {
  const qty = Math.abs(l.quantity);
  const shelf = l.unit_price || shelfUnitPrice({ unitOfMeasure: product.unit_of_measure, baseSellingPrice: product.base_selling_price, cartonPrice: product.carton_price });
  const salesValue = money(shelf * qty);
  const payout = money(salesValue * (1 - pct / 100));
  return {
    kind: 'loss', date: String(l.date), productId: product._id, productName: product.name, quantity: qty, unit: l.uom,
    shelfPrice: shelf, salesValue, commissionPct: pct, commission: money(salesValue - payout), payout, note: l.reason,
  };
}

const voidedAt = (s: ApiSale) => s.voided_at ?? String(s.updatedAt ?? s.date);

/**
 * Every statement for one supplier's partner sales, newest first, with payments, losses and late adjustments.
 * Based on the partner sales themselves, so a partner later switched to pay up front keeps what is owed.
 * A sale voided after its month was Paid stays on that statement and is reversed in the month it was voided; voided
 * while its month was still owed (Open, Due or Part paid), it simply drops off.
 */
export function partnerStatements(db: PartnerDb, supplierId: string, today: string): (Statement & { payments: StatementPayment[] })[] {
  const supplier = db.suppliers.find((s) => s._id === supplierId);
  const pays = db.statementPayments[supplierId] ?? {};
  const byMonth = new Map<string, StatementLine[]>();
  const add = (month: string, line: StatementLine) => byMonth.set(month, [...(byMonth.get(month) ?? []), line]);
  const voidedByMonth = new Map<string, ApiSale[]>();

  for (const s of db.sales) {
    const item = s.item ?? s.items?.[0];
    if (item?.partner_supplier_id !== supplierId) continue;
    const month = statementMonth(s.date);
    if (s.status === 'Voided') voidedByMonth.set(month, [...(voidedByMonth.get(month) ?? []), s]);
    else add(month, saleLine(s)!);
  }
  for (const l of db.stockLogs) {
    const p = db.products.find((x) => x._id === refId(l.item));
    if (!p || p.partner_supplier_id !== supplierId) continue;
    if (String(l.type).toUpperCase() === 'ADJUSTMENT' && l.quantity < 0) {
      add(statementMonth(String(l.date)), lossLine(l, p, p.commission_pct ?? supplier?.commission_pct ?? 15));
    }
  }
  if (byMonth.size === 0 && voidedByMonth.size === 0 && Object.keys(pays).length === 0) return [];

  const current = statementMonth(today);
  const changes: { month: string; line: StatementLine; landsIn: string }[] = [];
  for (const [month, voided] of voidedByMonth) {
    const base = (byMonth.get(month) ?? []).reduce((t, l) => t + l.payout, 0);
    const sorted = [...voided].sort((a, b) => voidedAt(a).localeCompare(voidedAt(b)));
    let keptPayout = 0;
    sorted.forEach((v, i) => {
      const when = voidedAt(v);
      if (statementMonth(when) <= month) return; // voided while its own month was open: just gone
      const stillLive = sorted.slice(i).reduce((t, x) => t + (saleLine(x)?.payout ?? 0), 0);
      const owedThen = base + keptPayout + stillLive;
      const day = lagosDayOf(when);
      const paidThen = (pays[month] ?? []).filter((p) => p.paidOn <= day).reduce((t, p) => t + p.amount, 0);
      if (owedThen > 0 && paidThen >= owedThen - 0.005) {
        const line = saleLine(v)!;
        add(month, line);
        keptPayout += line.payout;
        changes.push({ month, line: { ...saleLine(v, -1)!, date: when }, landsIn: statementMonth(when) });
      }
    });
  }
  lateAdjustments({ paidMonths: new Set(changes.map((c) => c.month)), changes, nextOpenMonth: current })
    .forEach((a) => add(statementMonth(a.date), a));
  if (!byMonth.has(current)) byMonth.set(current, []);
  carryNegativeBalances(byMonth, current);
  return [...byMonth.keys()].sort().reverse().map((month) => buildStatement({ month, lines: byMonth.get(month) ?? [], payments: pays[month] ?? [], today }));
}

/** POST suppliers/:id/statements/:month/payments. */
export function recordStatementPayment(
  db: PartnerDb, supplierId: string, month: string,
  body: { amount?: number; paid_on?: string; reference?: string; note?: string }, by: string, today: string, newId: () => string,
): Result {
  const st = partnerStatements(db, supplierId, today).find((s) => s.month === month);
  if (!st) return { status: 404, data: { message: 'No statement for that month.' } };
  if (st.status === 'Open') return bad('This month is still open. Record payment once it ends.');
  const amount = money(Number(body.amount) || 0);
  if (amount <= 0) return bad('Enter the amount paid.');
  if (amount > st.balance) return bad(`Payment is more than the ₦${st.balance.toLocaleString('en-NG')} still owed.`);
  if (!body.reference?.trim()) return bad('Enter the payment reference.');
  const payment: StatementPayment = { id: newId(), amount, paidOn: body.paid_on || today, reference: body.reference.trim(), note: body.note?.trim() || undefined, recordedBy: by };
  const bySupplier = (db.statementPayments[supplierId] ??= {});
  (bySupplier[month] ??= []).push(payment);
  return { status: 200, data: partnerStatements(db, supplierId, today).find((s) => s.month === month) };
}
