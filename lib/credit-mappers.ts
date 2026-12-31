import type {
  ApiCreditCustomerSummary,
  ApiCreditRecord,
} from '@/types/api';
import type {
  CreditCustomerSummary,
  CreditSummaryMetrics,
  SaleCreditRecord,
} from '@/types/credits';
import { effectiveCreditStatus, toKobo } from './credit-status';

function toDateStr(value: string | Date | undefined | null): string {
  if (!value) return '';
  if (typeof value === 'string') return value.split('T')[0];
  return new Date(value).toISOString().split('T')[0];
}

export function mapCreditCustomerSummary(row: ApiCreditCustomerSummary): CreditCustomerSummary {
  return {
    customerId: row.customer_id,
    customerName: row.customer_name,
    totalOutstanding: row.total_outstanding,
    openCreditCount: row.open_credit_count,
    overdueCount: row.overdue_count,
    oldestDueDate: row.oldest_due_date ? toDateStr(row.oldest_due_date) : null,
    flaggedCount: row.flagged_count ?? 0,
    phone: row.customer_phone || undefined,
    overdueAmount: row.overdue_amount,
    lastPaymentDate: row.last_payment_date ? toDateStr(row.last_payment_date) : row.last_payment_date,
    dueThisWeekCount: row.due_this_week_count,
    dueThisWeekAmount: row.due_this_week_amount,
    outlets: (row.outlets ?? []).map((o) => ({
      hubId: o.hub_id,
      totalOutstanding: o.total_outstanding,
      openCreditCount: o.open_credit_count,
      overdueCount: o.overdue_count,
    })),
  };
}

export function mapCreditRecord(row: ApiCreditRecord): SaleCreditRecord {
  const amountOwed = toKobo(row.amount_owed);
  const status = effectiveCreditStatus(row.status, amountOwed);
  const productName =
    row.sale?.item?.product_name ||
    row.sale?.product_details ||
    undefined;
  return {
    id: row.id,
    customerId: row.customer_id,
    customerName: row.customer_name,
    sale: row.sale
      ? {
          id: row.sale.id,
          date: toDateStr(row.sale.date),
          amount: row.sale.amount,
          paymentMode: row.sale.payment_mode,
          productDetails: productName,
          productName,
          quantity: row.sale.item?.quantity,
          unit: row.sale.item?.unit,
        }
      : {
          id: '',
          date: toDateStr(row.date_issued),
          amount: row.original_amount,
          paymentMode: 'Full Credit',
        },
    originalAmount: row.original_amount,
    amountOwed,
    dateIssued: toDateStr(row.date_issued),
    dueDate: toDateStr(row.due_date),
    lastPaymentDate: row.last_payment_date ? toDateStr(row.last_payment_date) : undefined,
    status,
    paymentTerms: row.payment_terms,
    extensionCount: row.extension_count ?? 0,
    flagged: row.flagged,
    flagReason: row.flag_reason,
    reviewId: row.review_id ?? null,
    archived: row.archived_at
      ? { on: toDateStr(row.archived_at), byName: row.archived_by_name || undefined, reason: row.archive_reason || undefined }
      : null,
    payments: (row.payments ?? []).map((p) => ({
      id: p.id,
      date: toDateStr(p.date),
      amount: p.amount,
      method: p.method as SaleCreditRecord['payments'][0]['method'],
      recordedByName: p.recorded_by_name,
      kind: (p as { kind?: 'payment' | 'write_off' }).kind ?? 'payment',
      note: p.note,
      referenceId: p.reference_id,
      balanceAfter: p.balance_after,
    })),
    dueDateExtensions: (row.due_date_extensions ?? []).map((e) => ({
      previousDueDate: toDateStr(e.previous_due_date),
      newDueDate: toDateStr(e.new_due_date),
      extendedAt: e.extended_at,
      extendedByName: e.extended_by_name,
      reason: e.reason,
    })),
  };
}

/** Open credits split into the ones being collected, which every figure counts, and the archived ones. */
export function splitArchived(credits: SaleCreditRecord[]): { working: SaleCreditRecord[]; archived: SaleCreditRecord[]; archivedTotal: number } {
  const open = credits.filter((c) => c.status !== 'Clear' && c.status !== 'Voided');
  const archived = open.filter((c) => c.archived);
  return { working: open.filter((c) => !c.archived), archived, archivedTotal: toKobo(archived.reduce((s, c) => s + c.amountOwed, 0)) };
}

export interface OutletDebt {
  amount: number;
  overdueCustomers: number;
}

/** What is owed at each outlet (by hub id), going by where each sale was recorded. */
export function owedByOutlet(summary: CreditCustomerSummary[]): Map<string, OutletDebt> {
  const owed = new Map<string, OutletDebt>();
  for (const o of summary.flatMap((row) => row.outlets)) {
    const debt = owed.get(o.hubId) ?? { amount: 0, overdueCustomers: 0 };
    debt.amount += o.totalOutstanding;
    if (o.overdueCount > 0) debt.overdueCustomers += 1;
    owed.set(o.hubId, debt);
  }
  return owed;
}

export function buildMetricsFromSummary(summary: CreditCustomerSummary[]): CreditSummaryMetrics {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let overdueItemCount = 0;
  let flaggedCount = 0;
  let totalDaysOverdue = 0;

  summary.forEach((row) => {
    overdueItemCount += row.overdueCount;
    flaggedCount += row.flaggedCount;
    if (row.oldestDueDate && row.overdueCount > 0) {
      const due = new Date(row.oldestDueDate);
      due.setHours(0, 0, 0, 0);
      const days = Math.floor((today.getTime() - due.getTime()) / 86400000);
      if (days > 0) totalDaysOverdue += days;
    }
  });

  return {
    totalOutstanding: summary.reduce((s, r) => s + r.totalOutstanding, 0),
    overdueItemCount,
    customersWithCredit: summary.length,
    flaggedCount,
    avgDaysOverdue:
      summary.filter((r) => r.overdueCount > 0).length > 0
        ? Math.round(
            totalDaysOverdue / summary.filter((r) => r.overdueCount > 0).length,
          )
        : 0,
  };
}
