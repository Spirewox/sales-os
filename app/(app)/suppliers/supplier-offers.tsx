'use client';

import Link from 'next/link';
import { useProductProposals } from '@/hooks/use-proposals';
import { formatMoney } from '@/lib/format';
import { PROPOSAL_STATUS_LABEL, proposalTone } from '@/lib/product-proposals';
import { StatusBadge } from '@/components/app';
import { perUnit } from '@/components/product-proposal-parts';

/** Products this supplier has offered that are still open, each linking to its review. Nothing when there are none. */
export function SupplierOffers({ supplierId }: Readonly<{ supplierId: string }>) {
  const { data = [] } = useProductProposals();
  const open = data.filter((p) => p.supplierId === supplierId && (p.status === 'waiting' || p.status === 'changes'));
  if (open.length === 0) return null;
  return (
    <section aria-label="Offered products" className="mb-5 space-y-2">
      <h3 className="text-sm font-semibold">Offered, not yet accepted</h3>
      <ul className="divide-y rounded-xl border px-3">
        {open.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <Link href={`/suppliers?tab=reviews&proposal=${p.id}`} className="text-sm font-medium hover:text-primary hover:underline">{p.details.name}</Link>
              <p className="text-xs text-muted-foreground tabular-nums">{formatMoney(p.details.price)} per {perUnit(p.details.unit)}{p.details.commissionPct != null ? `, ${p.details.commissionPct}% commission rate` : ''}</p>
            </div>
            <StatusBadge tone={proposalTone(p.status, 'staff')}>{PROPOSAL_STATUS_LABEL[p.status]}</StatusBadge>
          </li>
        ))}
      </ul>
    </section>
  );
}
