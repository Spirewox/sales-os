'use client';

import { useState } from 'react';
import { ArrowLeft, Banknote, FileText } from 'lucide-react';
import { usePartnerStatement, usePartnerStatements, type PartnerStatement } from '@/hooks/use-queries';
import { useExport } from '@/hooks/use-export';
import { usePermissions } from '@/hooks/use-permissions';
import type { Supplier } from '@/types';
import { formatCount, formatDate, formatMoney, formatMoneyShort } from '@/lib/format';
import { unitsByUnit, type StatementLine, type StatementStatus } from '@/lib/partner-suppliers';
import { formatStockQuantity } from '@/lib/format-carton-stock';
import { STATEMENT_EXPORT_COLUMNS, statementMonthLabel, statementTitle } from '@/lib/exports/statements';
import { Button } from '@/components/ui/button';
import { DataTable, EmptyState, KpiStrip, RowAction, StatusBadge, type Column, type Tone } from '@/components/app';
import { StatementPaymentForm } from './statement-payment-form';

const STATUS_TONE: Record<StatementStatus, Tone> = { Open: 'neutral', Due: 'warning', 'Part paid': 'warning', Paid: 'good' };
const LINE_KIND: Record<StatementLine['kind'], string> = { sale: 'Sale', loss: 'Loss', adjustment: 'Adjustment' };
type MonthRow = Omit<PartnerStatement, 'lines'>;

const lastPaidOn = (s: MonthRow) => s.payments.reduce((m, p) => (p.paidOn > m ? p.paidOn : m), '');

/** A partner's monthly statements: what sold, what we owe, and what has been paid. Open one for its lines. */
export function SupplierStatementsTab({ supplier }: Readonly<{ supplier: Supplier }>) {
  const { data: statements = [], isLoading } = usePartnerStatements(supplier.id);
  const [month, setMonth] = useState<string | null>(null);

  if (month) return <StatementView supplier={supplier} month={month} onBack={() => setMonth(null)} />;

  const columns: Column<MonthRow>[] = [
    { id: 'month', header: 'Month', mobile: 'title', sortValue: (s) => s.month, cell: (s) => statementMonthLabel(s.month) },
    { id: 'status', header: 'Status', mobile: 'meta', cell: (s) => <StatusBadge tone={STATUS_TONE[s.status]}>{s.status}</StatusBadge> },
    { id: 'owed', header: 'Owed', align: 'right', mobile: 'value', sortValue: (s) => s.owed, cell: (s) => formatMoney(s.owed) },
    { id: 'paid', header: 'Paid', align: 'right', hideBelow: 'lg', sortValue: (s) => s.paid, cell: (s) => formatMoney(s.paid) },
    { id: 'balance', header: 'Balance', align: 'right', hideBelow: 'lg', sortValue: (s) => s.balance, cell: (s) => (s.status === 'Open' ? '-' : formatMoney(s.balance)) },
    { id: 'paidOn', header: 'Paid on', hideBelow: 'xl', cell: (s) => (lastPaidOn(s) ? formatDate(lastPaidOn(s)) : '-') },
  ];

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        One statement a month: every unit of {supplier.name}&apos;s that sold at the shelf price, less our commission, plus any stock lost in our care. The current month stays open until it ends.
      </p>
      <DataTable
        label="Statements"
        columns={columns}
        rows={statements}
        getRowId={(s) => s.month}
        onRowClick={(s) => setMonth(s.month)}
        loading={isLoading}
        defaultSort={{ id: 'month', dir: 'desc' }}
        pageSize={12}
        fixedPageSize
        empty={<EmptyState size="compact" icon={<FileText />} title="No statements yet" description={`Statements start the month ${supplier.name}'s products first sell.`} />}
      />
    </div>
  );
}

function StatementView({ supplier, month, onBack }: Readonly<{ supplier: Supplier; month: string; onBack: () => void }>) {
  const { data: st, isLoading } = usePartnerStatement(supplier.id, month);
  const { can } = usePermissions();
  const [paying, setPaying] = useState(false);
  const title = statementTitle(supplier.name, month);
  const exporter = useExport<StatementLine>({
    module: 'partner-statement',
    title,
    noun: { one: 'line', many: 'lines' },
    columns: STATEMENT_EXPORT_COLUMNS,
    filters: () => [`${supplier.name}, ${statementMonthLabel(month)}`, st ? `${st.status}, owed ${formatMoney(st.owed)}, paid ${formatMoney(st.paid)}` : ''].filter(Boolean),
    fetchPage: async () => ({ items: st?.lines ?? [], totalPages: 1 }),
    disabled: !st || st.lines.length === 0,
  });
  const canPay = can('suppliers.mark_statement_paid') && !!st && (st.status === 'Due' || st.status === 'Part paid');

  const columns: Column<StatementLine>[] = [
    { id: 'date', header: 'Date', mobile: 'meta', sortValue: (l) => l.date, cell: (l) => formatDate(l.date, { day: 'numeric', month: 'short' }) },
    {
      id: 'product', header: 'Product', mobile: 'title', sortValue: (l) => l.productName.toLowerCase(),
      cell: (l) => (
        <span className="flex min-w-0 flex-col">
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <span className="truncate">{l.productName}</span>
            {l.kind !== 'sale' && <StatusBadge tone={l.kind === 'loss' ? 'warning' : 'neutral'}>{LINE_KIND[l.kind]}</StatusBadge>}
          </span>
          {(l.note || l.flag) && <span className="truncate text-xs text-muted-foreground">{l.flag === 'credit_without_consent' ? 'Credit sale without partner consent' : l.note}</span>}
        </span>
      ),
    },
    { id: 'qty', header: 'Quantity', align: 'right', mobile: 'meta', sortValue: (l) => l.quantity, cell: (l) => (l.unit ? <span className="whitespace-nowrap">{formatStockQuantity(l.quantity, l.unit)} {l.unit}</span> : '-') },
    { id: 'value', header: 'Sales value', align: 'right', hideBelow: 'lg', sortValue: (l) => l.salesValue, cell: (l) => formatMoney(l.salesValue) },
    { id: 'commission', header: 'Commission', align: 'right', hideBelow: 'xl', sortValue: (l) => l.commission, cell: (l) => <span className="whitespace-nowrap">{formatMoney(l.commission)} <span className="text-xs text-muted-foreground">{l.commissionPct}%</span></span> },
    { id: 'payout', header: 'Payout', align: 'right', mobile: 'value', sortValue: (l) => l.payout, cell: (l) => <span className="font-medium">{formatMoney(l.payout)}</span> },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft aria-hidden /> All statements</Button>
        <div className="flex items-center gap-2">
          {exporter.menu}
          {canPay && <RowAction tone="primary" onClick={() => setPaying(true)}><Banknote aria-hidden /> Record payment</RowAction>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">{statementMonthLabel(month)}</h3>
        {st && <StatusBadge tone={STATUS_TONE[st.status]}>{st.status}</StatusBadge>}
        {st && st.status !== 'Open' && st.balance > 0 && <span className="text-xs text-muted-foreground">{formatMoney(st.balance)} still owed</span>}
      </div>
      <KpiStrip
        label={`${title} totals`}
        loading={isLoading}
        cells={[
          // Kg, cartons and units don't add up, so the quantity sold is given per unit.
          { label: 'Sales', value: formatCount(st?.lines.filter((l) => l.kind === 'sale').length ?? 0), detail: st ? unitsByUnit(st.lines) || 'Nothing sold' : undefined },
          { label: 'Sales value', value: formatMoneyShort(st?.salesValue ?? 0), detail: `${formatMoney(st?.salesValue ?? 0)} at shelf price` },
          { label: 'Commission', value: formatMoneyShort(st?.commission ?? 0), detail: `${formatMoney(st?.commission ?? 0)} kept by FudFarmer` },
          { label: 'Owed', value: formatMoneyShort(st?.owed ?? 0), detail: st && st.paid > 0 ? `${formatMoney(st.owed)}, ${formatMoney(st.paid)} paid` : `${formatMoney(st?.owed ?? 0)}, nothing paid yet` },
        ]}
      />
      {st && st.payments.length > 0 && (
        <section aria-labelledby="statement-payments" className="rounded-xl border">
          <h4 id="statement-payments" className="border-b px-4 py-2.5 text-sm font-semibold">Payments</h4>
          <ul className="divide-y">
            {st.payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block">{formatDate(p.paidOn)} · <span className="font-mono text-xs">{p.reference}</span></span>
                  {(p.note || p.recordedBy) && <span className="block truncate text-xs text-muted-foreground">{[p.note, p.recordedBy && `Recorded by ${p.recordedBy}`].filter(Boolean).join(' · ')}</span>}
                </span>
                <span className="shrink-0 font-medium tabular-nums">{formatMoney(p.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <DataTable
        label={`${title} lines`}
        columns={columns}
        rows={st?.lines ?? []}
        getRowId={(l) => `${l.kind}-${l.saleId ?? l.productId}-${l.date}`}
        loading={isLoading}
        defaultSort={{ id: 'date', dir: 'desc' }}
        pageSize={10}
        fixedPageSize
        empty={<EmptyState size="compact" icon={<FileText />} title="Nothing sold this month yet" description="Lines appear as the partner's products sell." />}
      />
      {paying && st && <StatementPaymentForm supplier={supplier} statement={st} onClose={() => setPaying(false)} />}
    </div>
  );
}
