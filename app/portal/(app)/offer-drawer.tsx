'use client';

import { useState } from 'react';
import { Pencil, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAcceptSuggestedRate, useWithdrawOffer } from '@/hooks/use-portal';
import type { SupplierTerms } from '@/lib/partner-suppliers';
import { PROPOSAL_STATUS_LABEL, canSupplierEdit, commissionSplit, proposalTone, type PortalProposal } from '@/lib/product-proposals';
import { formatMoney } from '@/lib/format';
import { ConfirmDialog, EntityDrawer, OverflowMenu, StatusBadge } from '@/components/app';
import { CommissionSplit, ProposalDetailsList, ProposalHistory, perUnit } from '@/components/product-proposal-parts';
import { Button } from '@/components/ui/button';

/** One product the supplier offered: where it stands, what Fudfarmer asked for, and how to answer. */
export function OfferDrawer({ offer: o, terms, onEdit, onClose }: Readonly<{ offer: PortalProposal; terms: SupplierTerms; onEdit: () => void; onClose: () => void }>) {
  const takeRate = useAcceptSuggestedRate();
  const withdraw = useWithdrawOffer();
  const [withdrawing, setWithdrawing] = useState(false);
  const open = canSupplierEdit(o.status);
  const asked = o.status === 'changes';
  const suggested = asked && terms === 'partner' ? o.suggestedCommission : undefined;
  // The one-click answer keeps their price, which only makes sense if it was a shelf price to begin with.
  const oneClick = suggested != null && !o.termsChanged;
  const name = o.details.name;

  // Awaited, not a mutate callback: the refreshed list no longer has this offer, so the drawer is gone by then.
  const confirmWithdraw = async () => {
    try {
      await withdraw.mutateAsync({ id: o.id, version: o.version });
      toast.success(`${name} withdrawn.`);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'That did not work. Try again.');
      setWithdrawing(false);
    }
  };

  return (
    <EntityDrawer
      onClose={onClose}
      dismissible={!withdrawing}
      title={name}
      subtitle={`${o.details.category}, sold by the ${perUnit(o.details.unit)}`}
      status={<StatusBadge tone={proposalTone(o.status, 'supplier')}>{PROPOSAL_STATUS_LABEL[o.status]}</StatusBadge>}
      actions={open ? (
        <>
          {oneClick && (
            <Button
              loading={takeRate.isPending}
              onClick={() => takeRate.mutate({ id: o.id, version: o.version }, {
                onSuccess: () => toast.success(`${name} sent back at ${suggested}% commission.`),
                onError: (e) => toast.error(e.message),
              })}
            >
              Use {suggested}% and resubmit
            </Button>
          )}
          <Button variant={asked && !oneClick ? 'default' : 'outline'} onClick={onEdit}><Pencil aria-hidden /> {asked ? 'Edit and resubmit' : 'Edit product'}</Button>
        </>
      ) : undefined}
      overflow={open ? <OverflowMenu label={`More actions for ${name}`} items={[{ label: 'Withdraw', icon: <Undo2 />, destructive: true, onSelect: () => setWithdrawing(true) }]} /> : undefined}
    >
      <div className="space-y-5">
        {asked && (
          <section aria-label="What Fudfarmer asked for" className="space-y-1 rounded-xl border border-warning/40 bg-warning/5 p-3 text-sm">
            <p className="font-medium">Fudfarmer asked for changes</p>
            <p className="break-words">{o.reviewNote}</p>
            {suggested != null && (
              <p>
                Suggested commission rate <span className="font-medium">{suggested}%</span>.{oneClick && <> At {formatMoney(o.details.price)} you would earn {formatMoney(commissionSplit(o.details.price, suggested).earns)} per {perUnit(o.details.unit)}.</>}
              </p>
            )}
          </section>
        )}
        {o.termsChanged && (
          <p className="text-sm">
            {terms === 'partner'
              ? 'You are now a partner. Edit this product to give its shelf price and commission rate.'
              : 'You are now paid up front. Edit this product to give the price you charge Fudfarmer.'}
          </p>
        )}
        {o.status === 'rejected' && (
          <section aria-label="Why it was rejected" className="space-y-1 rounded-xl border p-3 text-sm">
            <p className="font-medium">Why it was rejected</p>
            <p className="break-words">{o.reviewNote}</p>
            <p className="text-muted-foreground">This is final. You can offer it again as a new product.</p>
          </section>
        )}
        {o.status === 'waiting' && <p className="text-sm text-muted-foreground">Fudfarmer is reviewing this. We email you when there is an answer.</p>}
        {o.awaitingDelivery && <p className="text-sm text-muted-foreground">Accepted. It stays here until Fudfarmer receives your first delivery.</p>}
        {terms === 'partner' && !o.termsChanged && <p className="text-sm tabular-nums"><CommissionSplit details={o.details} side="supplier" /></p>}
        <ProposalDetailsList details={o.details} terms={o.termsChanged ? 'upfront' : terms} side="supplier" priceLabel={o.termsChanged ? 'Price you gave before' : undefined} />
        <ProposalHistory history={o.history} />
      </div>
      {withdrawing && (
        <ConfirmDialog
          title={`Withdraw ${name}?`}
          message="Fudfarmer stops reviewing it and it leaves your list. You can offer it again later."
          confirmLabel="Withdraw product"
          busy={withdraw.isPending}
          onCancel={() => setWithdrawing(false)}
          onConfirm={() => void confirmWithdraw()}
        />
      )}
    </EntityDrawer>
  );
}
