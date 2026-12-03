import { csvDate, type ExportColumn } from '@/lib/export';
import type { StatementLine } from '@/lib/partner-suppliers';

const KIND_LABEL: Record<StatementLine['kind'], string> = { sale: 'Sale', loss: 'Loss', adjustment: 'Adjustment' };

/** One partner statement's lines: what sold, losses in our care, and late adjustments. */
export const STATEMENT_EXPORT_COLUMNS: ExportColumn<StatementLine>[] = [
  { header: 'Date', value: (l) => csvDate(l.date) },
  { header: 'Type', value: (l) => KIND_LABEL[l.kind] },
  { header: 'Sale', value: (l) => l.saleId },
  { header: 'Product', value: (l) => l.productName },
  { header: 'Quantity', value: (l) => l.quantity },
  { header: 'Unit', value: (l) => l.unit },
  { header: 'Shelf price', value: (l) => l.shelfPrice },
  { header: 'Sales value', value: (l) => l.salesValue },
  { header: 'Commission %', value: (l) => l.commissionPct },
  { header: 'Commission', value: (l) => l.commission },
  { header: 'Payout', value: (l) => l.payout },
  { header: 'Location', value: (l) => l.location },
  { header: 'Note', value: (l) => (l.flag === 'credit_without_consent' ? 'Credit sale without partner consent' : l.note) },
];

/** "Ade Farms statement, November 2026". */
export function statementTitle(partner: string, month: string): string {
  return `${partner} statement, ${statementMonthLabel(month)}`;
}

/** "November 2026" for "2026-11". */
export function statementMonthLabel(month: string): string {
  return new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}
