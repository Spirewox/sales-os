import type { Sale } from '@/types';
import type { CreditPayment, SaleCreditRecord } from '@/types/credits';
import type { ExportColumn } from '@/lib/export';
import { formatNairaExact } from '@/lib/credit-status';
import { plural } from '@/lib/format';

// One customer's sales and credit, for files that may be sent to that customer: no profit, margin,
// cost, flags or internal notes in either.

const newestFirst = (a: string, b: string) => b.localeCompare(a);
const sum = <T>(rows: T[], value: (row: T) => number) => rows.reduce((total, r) => total + value(r), 0);

/** Filename part from a customer's name: "Mama Put & Co." gives "mama-put-co". */
export function customerSlug(name: string): string {
  const slug = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-+|-+$/g, '');
  return slug || 'customer';
}

/**
 * Whether a sale is paid. Repaying a credit changes the credit record and never the sale, so a
 * credit sale is read from its credit record, when the viewer can see it.
 */
function paymentState(sale: Sale, credit: SaleCreditRecord | undefined): string {
  if (!sale.isCredit) return sale.status;
  if (!credit) return 'On credit';
  if (credit.status === 'Clear') return 'Credit, cleared';
  return credit.status === 'Overdue' ? 'Credit, overdue' : 'Credit, owing';
}

/** Sales history, one row per product (see saleRows). */
export function customerSalesColumns(credits: SaleCreditRecord[]): ExportColumn<Sale>[] {
  const creditBySale = new Map(credits.filter((c) => c.sale.id).map((c) => [c.sale.id, c]));
  return [
    { header: 'Date', value: (s) => s.date },
    { header: 'Product', value: (s) => s.item?.productName ?? s.productDetails },
    { header: 'Quantity', value: (s) => s.item?.quantity },
    { header: 'Unit', value: (s) => s.item?.saleUnit ?? s.item?.unit },
    { header: 'Unit price', value: (s) => s.item?.unitPrice },
    { header: 'Discount', value: (s) => s.discount },
    { header: 'Amount', value: (s) => s.amount },
    { header: 'Payment', value: (s) => paymentState(s, creditBySale.get(s.id)) },
    { header: 'Outlet', value: (s) => s.hubName },
    { header: 'Sold by', value: (s) => s.agentName },
  ];
}

export const customerSalesRows = <T extends Sale>(rows: T[]): T[] =>
  rows.filter((s) => s.status !== 'Voided').sort((a, b) => newestFirst(a.date, b.date));

export function customerSalesTotals(rows: Sale[]): string {
  return `Total ${formatNairaExact(sum(rows, (s) => s.amount))} across ${plural(new Set(rows.map((s) => s.id)).size, 'order')}.`;
}

const isWriteOff = (p: CreditPayment) => p.kind === 'write_off' || p.method === 'Write-off';
const writtenOff = (c: SaleCreditRecord) => sum(c.payments.filter(isWriteOff), (p) => p.amount);
/** What the customer paid back: the drop in the balance, less anything written off. Kept to whole kobo. */
const repaid = (c: SaleCreditRecord) => Math.round((c.originalAmount - c.amountOwed - writtenOff(c)) * 100) / 100;

function paymentLine(p: CreditPayment): string {
  if (isWriteOff(p)) return `${p.date}: ${formatNairaExact(p.amount)} written off`;
  return `${p.date}: ${formatNairaExact(p.amount)}${p.method ? ` ${p.method}` : ''}`;
}

/** Credit history, one row per credit sale, cleared ones included. */
export const CUSTOMER_CREDIT_COLUMNS: ExportColumn<SaleCreditRecord>[] = [
  { header: 'Date', value: (c) => c.dateIssued },
  { header: 'Product', value: (c) => c.sale.productName || c.sale.productDetails || 'Credit sale' },
  { header: 'Credit given', value: (c) => c.originalAmount },
  { header: 'Repaid', value: repaid },
  { header: 'Balance', value: (c) => c.amountOwed },
  { header: 'Due date', value: (c) => c.dueDate },
  { header: 'Status', value: (c) => c.status },
  { header: 'Repayments', value: (c) => [...c.payments].sort((a, b) => a.date.localeCompare(b.date)).map(paymentLine).join('; ') },
];

/** A voided credit was never owed, so it is left out, as voided sales are. */
export const customerCreditRows = (credits: SaleCreditRecord[]): SaleCreditRecord[] =>
  credits.filter((c) => c.status !== 'Voided').sort((a, b) => newestFirst(a.dateIssued, b.dateIssued));

export function customerCreditTotals(rows: SaleCreditRecord[]): string {
  const off = sum(rows, writtenOff);
  return [
    `Credit given ${formatNairaExact(sum(rows, (c) => c.originalAmount))}`,
    `repaid ${formatNairaExact(sum(rows, repaid))}`,
    ...(off > 0 ? [`written off ${formatNairaExact(off)}`] : []),
    `balance ${formatNairaExact(sum(rows, (c) => c.amountOwed))}`,
  ].join(', ') + '.';
}
