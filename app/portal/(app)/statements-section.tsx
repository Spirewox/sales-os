'use client';

import { useState } from 'react';
import { ArrowLeft, FileText } from 'lucide-react';
import { usePortalStatement, usePortalStatements, type PortalStatement } from '@/hooks/use-portal';
import { useExport } from '@/hooks/use-export';
import { formatDate, formatMoney, formatMoneyShort } from '@/lib/format';
import { formatStockQuantity } from '@/lib/format-carton-stock';
import { unitsByUnit, type StatementLine, type StatementStatus } from '@/lib/partner-suppliers';
import { STATEMENT_EXPORT_COLUMNS, statementMonthLabel, statementTitle } from '@/lib/exports/statements';
import { Button } from '@/components/ui/button';
import { DataTable, EmptyState, KpiStrip, StatusBadge, type Column, type Tone } from '@/components/app';

const STATUS_TONE: Record<StatementStatus, Tone> = { Open: 'neutral', Due: 'warning', 'Part paid': 'warning', Paid: 'good' };
type MonthRow = Omit<PortalStatement, 'lines'>;

/** A partner's monthly statements: what sold, our commission, what we owe and what we paid. Read only. */
export function StatementsSection({ supplier }: Readonly<{ supplier: string }>) {
  const { data = [], isPending } = usePortalStatements(true);
  const [month, setMonth] = useState<string | null>(null);
  if (month) return <MonthView supplier={supplier} month={month} onBack={() => setMonth(null)} />;
  const columns: Column<MonthRow>[] = [
    { id: 'month', header: 'Month', mobile: 'title', sortValue: (s) => s.month, cell: (s) => statementMonthLabel(s.month) },
    { id: 'status', header: 'Status', mobile: 'meta', cell: (s) => <StatusBadge tone={STATUS_TONE[s.status]}>{s.status}</StatusBadge> },
    { id: 'owed', header: 'Owed to you', align: 'right', mobile: 'value', sortValue: (s) => s.owed, cell: (s) => formatMoney(s.owed) },
    { id: 'paid', header: 'Paid', align: 'right', hideBelow: 'lg', sortValue: (s) => s.paid, cell: (s) => formatMoney(s.paid) },
    { id: 'balance', header: 'Still to pay', align: 'right', hideBelow: 'lg', sortValue: (s) => s.balance, cell: (s) => (s.status === 'Open' ? '-' : formatMoney(s.balance)) },
  ];
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">One statement a month: every unit of yours that sold at the shelf price, less our commission. The current month stays open until it ends; we pay what is due monthly.</p>
      <DataTable
        label="Statements" columns={columns} rows={data} getRowId={(s) => s.month} onRowClick={(s) => setMonth(s.month)} loading={isPending}
        defaultSort={{ id: 'month', dir: 'desc' }} pageSize={12} fixedPageSize
        empty={<EmptyState size="compact" icon={<FileText />} title="No statements yet" description="Your first statement starts the month your products first sell." />}
      />
    </div>
  );
}

function MonthView({ supplier, month, onBack }: Readonly<{ supplier: string; month: string; onBack: () => void }>) {
  const { data: st, isPending } = usePortalStatement(month);
  const title = statementTitle(supplier, month);
  const exporter = useExport<StatementLine>({
    module: 'statement', title, noun: { one: 'line', many: 'lines' }, columns: STATEMENT_EXPORT_COLUMNS,
    filters: () => (st ? [`${st.status}, owed ${formatMoney(st.owed)}, paid ${formatMoney(st.paid)}`] : []),
    fetchPage: async () => ({ items: st?.lines ?? [], totalPages: 1 }), disabled: !st || st.lines.length === 0,
  });
  const columns: Column<StatementLine>[] = [
    { id: 'date', header: 'Date', mobile: 'meta', sortValue: (l) => l.date, cell: (l) => formatDate(l.date, { day: 'numeric', month: 'short' }) },
    {
      id: 'product', header: 'Product', mobile: 'title', sortValue: (l) => l.productName.toLowerCase(),
      cell: (l) => (
        <span className="flex min-w-0 flex-col">
          <span className="inline-flex flex-wrap items-center gap-1.5">{l.productName}{l.kind !== 'sale' && <StatusBadge tone={l.kind === 'loss' ? 'warning' : 'neutral'}>{l.kind === 'loss' ? 'Loss' : 'Adjustment'}</StatusBadge>}</span>
          {l.note && <span className="text-xs text-muted-foreground">{l.note}</span>}
        </span>
      ),
    },
    { id: 'qty', header: 'Quantity', align: 'right', mobile: 'meta', sortValue: (l) => l.quantity, cell: (l) => (l.unit ? <span className="whitespace-nowrap">{formatStockQuantity(l.quantity, l.unit)} {l.unit}</span> : '-') },
    { id: 'value', header: 'Sales value', align: 'right', hideBelow: 'lg', sortValue: (l) => l.salesValue, cell: (l) => formatMoney(l.salesValue) },
    { id: 'payout', header: 'You earn', align: 'right', mobile: 'value', sortValue: (l) => l.payout, cell: (l) => <span className="font-medium">{formatMoney(l.payout)}</span> },
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft aria-hidden /> All statements</Button>
        {exporter.menu}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold">{statementMonthLabel(month)}</h2>
        {st && <StatusBadge tone={STATUS_TONE[st.status]}>{st.status}</StatusBadge>}
      </div>
      <KpiStrip
        label={`${title} totals`} loading={isPending}
        cells={[
          { label: 'Sales value', value: formatMoneyShort(st?.salesValue ?? 0), detail: st ? unitsByUnit(st.lines) || 'Nothing sold' : undefined },
          { label: 'Commission', value: formatMoneyShort(st?.commission ?? 0), detail: 'Kept by Fudfarmer' },
          { label: 'Owed to you', value: formatMoneyShort(st?.owed ?? 0), detail: formatMoney(st?.owed ?? 0) },
          { label: 'Paid', value: formatMoneyShort(st?.paid ?? 0), detail: st?.payments.length ? st.payments.map((p) => `${formatDate(p.paidOn, { day: 'numeric', month: 'short' })}, ${p.reference}`).join('; ') : 'Nothing paid yet' },
        ]}
      />
      <DataTable
        label={`${title} lines`} columns={columns} rows={st?.lines ?? []} getRowId={(l) => `${l.kind}-${l.saleId ?? l.productId}-${l.date}-${l.payout}`} loading={isPending}
        defaultSort={{ id: 'date', dir: 'desc' }} pageSize={15} fixedPageSize
        empty={<EmptyState size="compact" icon={<FileText />} title="Nothing sold this month yet" description="Lines appear as your products sell." />}
      />
    </div>
  );
}
