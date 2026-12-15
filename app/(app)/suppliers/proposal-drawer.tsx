'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, MessageSquareText, X } from 'lucide-react';
import { useInventory } from '@/hooks/use-queries';
import { useLatestProposal } from '@/hooks/use-proposals';
import { usePermissions } from '@/hooks/use-permissions';
import { formatCount, formatMoney } from '@/lib/format';
import { shelfUnitPrice, supplierTermsLabel } from '@/lib/partner-suppliers';
import { PROPOSAL_STATUS_LABEL, canSplit, commissionSplit, proposalChanges, proposalTone, type ProposalChange, type StaffProposal } from '@/lib/product-proposals';
import { EntityDrawer, OverflowMenu, StatusBadge, type DrawerStat } from '@/components/app';
import { ProposalChanges, ProposalDetailsList, ProposalHistory, perUnit } from '@/components/product-proposal-parts';
import { Button } from '@/components/ui/button';
import { ProposalAcceptForm } from './proposal-accept-form';
import { ProposalChangesForm, ProposalRejectForm } from './proposal-answer-form';

/**
 * Review one offered product: what it costs and earns, what changed since the last review, what the partner gives on
 * their other products, then accept, request changes or reject. The offer shown is kept while a form is open, so a
 * decision is always about the version on screen.
 */
export function ProposalDrawer({ proposal, onClose }: Readonly<{ proposal: StaffProposal; onClose: () => void }>) {
  const { can } = usePermissions();
  const { data: inventory = [] } = useInventory();
  const latest = useLatestProposal();
  // `since`: what the supplier changed while a change request was being written.
  const [answer, setAnswer] = useState<{ kind: 'accept' | 'changes' | 'reject'; on: StaffProposal; since?: ProposalChange[] } | null>(null);
  const p = answer?.on ?? proposal;
  const d = p.details;
  const partner = p.terms === 'partner';
  const review = can('suppliers.review_products') && p.status === 'waiting';
  const termsChanged = p.status === 'waiting' && p.supplierTerms !== p.terms;
  const inactive = !p.supplierActive;
  const changed = p.status === 'waiting' && p.reviewedDetails ? proposalChanges(p.reviewedDetails, d, p.terms) : [];
  const others = partner ? inventory.filter((i) => i.partnerSupplierId === p.supplierId && i.id !== p.productId) : [];
  const done = () => { setAnswer(null); onClose(); };
  /** Keep the note being written and move it to the version the supplier has just saved; close if it's no longer ours to answer. */
  const rebase = () => setAnswer((a) => {
    const now = a && latest(a.on.id);
    return now?.status === 'waiting' ? { kind: 'changes', on: now, since: proposalChanges(a!.on.details, now.details, now.terms) } : null;
  });

  const stats: DrawerStat[] = partner && canSplit(d)
    ? [
      { label: 'Shelf price', value: formatMoney(d.price) },
      { label: 'Commission rate', value: `${d.commissionPct}%` },
      { label: 'They earn', value: formatMoney(commissionSplit(d.price, d.commissionPct).earns) },
      { label: 'We keep', value: formatMoney(commissionSplit(d.price, d.commissionPct).keeps) },
    ]
    : [
      { label: 'Their price', value: formatMoney(d.price) },
      { label: 'Can supply a month', value: d.monthlySupply != null ? `${formatCount(d.monthlySupply)} ${d.unit}` : 'Not given' },
      ...(p.sellingPrice != null ? [{ label: 'We sell at', value: formatMoney(p.sellingPrice) }] : []),
    ];

  return (
    <>
      <EntityDrawer
        onClose={onClose}
        dismissible={!answer}
        title={d.name}
        subtitle={`${p.supplierName}, ${supplierTermsLabel(p).toLowerCase()}. Priced per ${perUnit(d.unit)}`}
        status={<StatusBadge tone={proposalTone(p.status, 'staff')}>{PROPOSAL_STATUS_LABEL[p.status]}</StatusBadge>}
        actions={review ? (
          <>
            {!termsChanged && !inactive && <Button onClick={() => setAnswer({ kind: 'accept', on: p })}><Check aria-hidden /> Accept</Button>}
            <Button variant="outline" onClick={() => setAnswer({ kind: 'changes', on: p })}><MessageSquareText aria-hidden /> Request changes</Button>
          </>
        ) : undefined}
        overflow={review ? <OverflowMenu label={`More actions for ${d.name}`} items={[{ label: 'Reject product', icon: <X />, destructive: true, onSelect: () => setAnswer({ kind: 'reject', on: p }) }]} /> : undefined}
        stats={stats}
      >
        <div className="space-y-5">
          {termsChanged && (
            <p role="status" className="rounded-xl border border-warning/40 bg-warning/5 p-3 text-sm">
              {p.supplierName} is now {p.supplierTerms === 'partner' ? 'a partner' : 'pay up front'}, so this can&apos;t be accepted as it is. Request changes so they can give {p.supplierTerms === 'partner' ? 'a shelf price and commission rate' : 'the price they charge us'}.
            </p>
          )}
          {p.status === 'waiting' && inactive && <p role="status" className="rounded-xl border border-warning/40 bg-warning/5 p-3 text-sm">{p.supplierName} is deactivated. Reactivate them before you accept this.</p>}
          {p.status === 'changes' && <p className="text-sm text-muted-foreground">Waiting for {p.supplierName} to answer your change request.</p>}
          {p.status === 'accepted' && p.productId && (
            <p className="text-sm">
              {p.matched ? 'Linked to' : 'In Inventory as'} <Link href={`/inventory?product=${p.productId}`} className="font-medium text-primary hover:underline">{p.productName}</Link>.
            </p>
          )}
          {changed.length > 0 && (
            <section aria-label="Changed since your last review" className="space-y-2 rounded-xl border p-3">
              <h3 className="text-sm font-semibold">Changed since your last review</h3>
              <ProposalChanges changes={changed} />
            </section>
          )}
          <ProposalDetailsList details={d} terms={p.terms} side="staff" />
          {others.length > 0 && (
            <section aria-label="Commission rates on their other products" className="space-y-3">
              <h3 className="text-sm font-semibold">Commission rates on their other products</h3>
              <ul className="divide-y rounded-xl border px-3 text-sm">
                {others.map((i) => (
                  <li key={i.id} className="flex items-baseline justify-between gap-3 py-2">
                    <span className="min-w-0 truncate">{i.name}</span>
                    <span className="shrink-0 tabular-nums"><span className="text-muted-foreground">{formatMoney(shelfUnitPrice(i))}, </span><span className="font-medium">{i.commissionPct ?? '-'}%</span></span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <ProposalHistory history={p.history} />
          <Link href={`/suppliers?supplier=${p.supplierId}`} className="inline-block text-sm font-medium text-primary hover:underline">Open {p.supplierName}</Link>
        </div>
      </EntityDrawer>
      {answer?.kind === 'accept' && <ProposalAcceptForm proposal={answer.on} onClose={() => setAnswer(null)} onDone={done} />}
      {answer?.kind === 'changes' && <ProposalChangesForm proposal={answer.on} since={answer.since} onStale={rebase} onClose={() => setAnswer(null)} onDone={done} />}
      {answer?.kind === 'reject' && <ProposalRejectForm proposal={answer.on} onClose={() => setAnswer(null)} onDone={done} />}
    </>
  );
}
