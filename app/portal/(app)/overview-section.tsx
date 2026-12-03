'use client';

import { usePortalOverview } from '@/hooks/use-portal';
import { formatCount, formatMoney, formatMoneyShort } from '@/lib/format';
import { periodLabel, type Period } from '@/lib/period';
import type { PortalTerms } from '@/lib/portal';
import { KpiStrip, type KpiCell } from '@/components/app';
import { TrendChart } from './trend-chart';

/** The period at a glance. Pay-up-front suppliers see units and stock only, never what their products sold for. */
export function OverviewSection({ period, terms }: Readonly<{ period: Period; terms: PortalTerms }>) {
  const { data: o, isPending } = usePortalOverview(period);
  const partner = terms === 'partner';
  const when = periodLabel(period);
  const cells: KpiCell[] = partner
    ? [
        { label: 'Units sold', value: formatCount(o?.unitsSold ?? 0), detail: when },
        { label: 'Sales value', value: formatMoneyShort(o?.salesValue ?? 0), detail: `${formatMoney(o?.salesValue ?? 0)} at shelf price` },
        { label: 'You earn', value: formatMoneyShort(o?.earned ?? 0), detail: `${formatMoney(o?.earned ?? 0)}, paid monthly` },
        { label: 'Stock left', value: formatCount(o?.stockLeft ?? 0), detail: 'On our shelves now' },
      ]
    : [
        { label: 'Units sold', value: formatCount(o?.unitsSold ?? 0), detail: when },
        { label: 'Stock left', value: formatCount(o?.stockLeft ?? 0), detail: 'On our shelves now' },
        { label: 'Deliveries', value: formatCount(o?.deliveries.count ?? 0), detail: `${formatMoney(o?.deliveries.value ?? 0)} paid, ${when.toLowerCase()}` },
      ];
  return (
    <div className="space-y-4">
      <KpiStrip label={`Your figures, ${when.toLowerCase()}`} cells={cells} loading={isPending} />
      <TrendChart
        label={partner ? 'Sales value by month, at shelf price' : 'Units sold by month'}
        money={partner}
        data={(o?.trend ?? []).map((t) => ({ month: t.month, value: partner ? t.salesValue ?? 0 : t.units }))}
      />
    </div>
  );
}
