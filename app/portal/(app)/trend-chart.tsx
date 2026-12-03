'use client';

import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART_TOOLTIP, formatAxisMoney, formatCount, formatMoney } from '@/lib/format';

const monthLabel = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });

/** Units (or, for partners, sales value at shelf price) by month. */
export function TrendChart({ data, money, label }: Readonly<{ data: { month: string; value: number }[]; money: boolean; label: string }>) {
  if (data.length < 2) return null;
  const rows = data.map((d) => ({ ...d, month: monthLabel(d.month) }));
  return (
    <section aria-label={label} className="rounded-xl border bg-card p-4">
      <h3 className="mb-2 text-sm font-semibold">{label}</h3>
      <div className="h-40 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows}>
            <defs><linearGradient id="portalTrend" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.25} /><stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0} /></linearGradient></defs>
            <XAxis dataKey="month" tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
            <YAxis width={56} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} tickFormatter={(v) => (money ? formatAxisMoney(Number(v)) : formatCount(Number(v)))} />
            <Tooltip {...CHART_TOOLTIP} formatter={(v) => [money ? formatMoney(Number(v)) : formatCount(Number(v)), money ? 'Sales value' : 'Units sold']} />
            <Area type="monotone" dataKey="value" stroke="var(--chart-1)" fill="url(#portalTrend)" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
