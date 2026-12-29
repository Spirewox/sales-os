'use client';

import { KpiStrip, type KpiCell } from '@/components/app';
import { formatCount, formatMoneyShort, plural } from '@/lib/format';
import { LoadError } from './pos-utils';
import { useTransactionsSummary, type TransactionsSummary } from './operations';

/**
 * What happened at the tills, for whatever the filters match: money in by cash, transfer and card, and what
 * went out on credit. `full` (the Transactions tab) adds a row above with the number of transactions, the
 * total collected and split payments; Overview has its own totals, so it shows the one row.
 */
export function TransactionFigures({ filters, full, href }: Readonly<{ filters: Record<string, string | null | undefined>; full?: boolean; href?: string }>) {
  const summary = useTransactionsSummary(filters);
  const data = summary.data;
  const loading = summary.isPending || summary.isPlaceholderData;
  const cell = (label: string, value: (d: TransactionsSummary) => string, detail: (d: TransactionsSummary) => string): KpiCell =>
    ({ label, href, value: data ? value(data) : '-', detail: data ? detail(data) : undefined });

  const credit = cell('Given on credit', (d) => formatMoneyShort(d.credit.amount), (d) => `${formatCount(d.credit.full)} full, ${formatCount(d.credit.partial)} partial`);
  const methods = [
    cell('Cash', (d) => formatMoneyShort(d.cash.amount), (d) => plural(d.cash.count, 'cash payment')),
    cell('Transfers', (d) => formatMoneyShort(d.transfer.amount), (d) => plural(d.transfer.count, 'transfer')),
    cell('Card', (d) => formatMoneyShort(d.card.amount), (d) => plural(d.card.count, 'card payment')),
  ];
  return (
    <div className="space-y-4">
      <LoadError show={summary.isError} what="payment totals" retry={() => void summary.refetch()} />
      {full && (
        <KpiStrip
          label="Transaction figures"
          loading={loading}
          cells={[
            cell('Transactions', (d) => formatCount(d.transactions), (d) => `${formatCount(d.completed)} completed${d.unsettled ? `, ${formatCount(d.unsettled)} unfinished` : ''}`),
            cell('Money collected', (d) => formatMoneyShort(d.collected), () => 'Includes credit repayments'),
            credit,
            cell('Split payments', (d) => formatMoneyShort(d.split.amount), (d) => plural(d.split.count, 'transaction')),
          ]}
        />
      )}
      <KpiStrip
        label="Money by payment method"
        loading={loading}
        cells={full
          ? [...methods, { ...cell('Other', (d) => formatMoneyShort(d.other.amount), (d) => plural(d.other.count, 'other payment')), hidden: !data?.other.amount }]
          : [...methods, credit]}
      />
    </div>
  );
}
