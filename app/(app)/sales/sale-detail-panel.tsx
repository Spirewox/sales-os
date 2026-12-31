'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Banknote, Edit3, Flag, Printer, Trash2 } from 'lucide-react';
import type { Sale, DeliveryStatus, Hub, StockLog } from '@/types';
import type { Permission } from '@/lib/permissions';
import { useCustomerCredits } from '@/hooks/use-queries';
import { useSaleReview } from '@/hooks/use-credit-reviews';
import { CreditReviewDrawer } from '@/components/credits/credit-review-drawer';
import { OfflineChecks } from '@/components/credits/offline-checks';
import { FlagSaleForm } from './flag-sale-form';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';
import { lagosDay } from '@/lib/period';
import { EntityDrawer, OverflowMenu, RowAction, StatusBadge } from '@/components/app';
import { Button } from '@/components/ui/button';
import { isKitchenSale, isLockedSale, lockedSaleMessage, saleBalance, salePaymentStatus, saleRef, type DetailTab } from './sales-utils';
import { SaleDetailTabContent } from './sale-detail-tabs';
import { printSaleReceipt } from './sale-receipt';

export type SaleDetailPanelProps = Readonly<{
  sale: Sale;
  detailTab: DetailTab;
  setDetailTab: (tab: DetailTab) => void;
  isEditing: boolean;
  setIsEditing: (v: boolean) => void;
  editForm: Partial<Sale>;
  setEditForm: React.Dispatch<React.SetStateAction<Partial<Sale>>>;
  showVoidConfirm: boolean;
  setShowVoidConfirm: (v: boolean) => void;
  saleStockLogs: StockLog[];
  customerSalesHistory: Sale[];
  onClose: () => void;
  onSelectSale: (sale: Sale) => void;
  onStartEditing: () => void;
  onSaveEdit: () => void;
  onVoidSale: () => void;
  onUpdateDeliveryStatus: (id: string, status: DeliveryStatus) => void;
  savingEdit?: boolean;
  voidingSale?: boolean;
  updatingDelivery?: boolean;
  can: (permission: Permission) => boolean;
  isCompanyAdmin: boolean;
  activeHubs: Hub[];
  batchPriceError?: string | null;
}>;

/**
 * Sale drawer: amount and payment status up top, Record payment and Receipt, Edit, Flag for review
 * and Void in the overflow. Void is for company admins; everyone else flags the sale and a
 * reviewer decides. While a review is open the sale cannot be edited or voided.
 */
export function SaleDetailPanel(props: SaleDetailPanelProps) {
  const { sale, detailTab, setDetailTab, isEditing, setIsEditing, showVoidConfirm, setShowVoidConfirm, onClose, onStartEditing, onSaveEdit, onVoidSale, savingEdit = false, voidingSale = false, can, customerSalesHistory } = props;

  // The linked credit record carries repayments made after the sale, so it is the true balance.
  const { data: credits } = useCustomerCredits(sale.customerId || null);
  const credit = credits?.find((c) => c.sale?.id === sale.id);
  const creditOwed = credit && credit.status !== 'Voided' ? credit.amountOwed : null;
  const { paid, balance } = saleBalance(sale, creditOwed);
  const today = lagosDay();
  const status = salePaymentStatus(sale, { creditOwed, overdue: credit ? credit.status === 'Overdue' : undefined, today });
  const dueDate = credit?.dueDate || sale.dueDate;

  const { data: reviewData } = useSaleReview(sale.id);
  const review = reviewData?.review ?? null;
  const underReview = !!review && (review.status === 'open' || review.status === 'applying');
  const [flagging, setFlagging] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  const voided = sale.status === 'Voided';
  const locked = isLockedSale(sale);
  const canEdit = !voided && !locked && !underReview && can('sales.edit');
  const canVoid = !voided && !locked && !underReview && props.isCompanyAdmin && can('sales.void');
  const canFlag = !voided && !underReview && can('sales.view');
  const creditHref = `/credits?customer=${sale.customerId}`;

  const close = () => {
    if (isEditing && !window.confirm('Discard your changes to this sale?')) return;
    onClose();
  };

  const receipt = () => {
    if (!printSaleReceipt(sale, { balance })) toast.error('Allow pop-ups for this site to print the receipt.');
  };

  const actions = isEditing ? (
    <>
      <Button size="control" type="button" onClick={onSaveEdit} loading={savingEdit} className="h-8 text-sm">Save changes</Button>
      <button type="button" onClick={() => setIsEditing(false)} className="h-8 rounded-md border bg-background px-3 text-sm font-medium hover:bg-muted">Cancel</button>
    </>
  ) : (
    <>
      {!voided && balance > 0 && !credit?.archived && (
        <RowAction href={creditHref} tone="primary"><Banknote aria-hidden /> Record payment</RowAction>
      )}
      <RowAction onClick={receipt}><Printer aria-hidden /> Receipt</RowAction>
    </>
  );

  return (
    <EntityDrawer
      onClose={close}
      width="lg"
      title={formatMoney(sale.amount)}
      status={<StatusBadge domain="payment" status={status} />}
      subtitle={
        <>
          {sale.customerId ? (
            <Link href={`/customers?customer=${sale.customerId}`} className="font-medium text-foreground hover:underline">{sale.customerName}</Link>
          ) : sale.customerName}
          {` · Sale #${saleRef(sale.id)} · ${sale.channel || 'Walk-In'}`}
          {isKitchenSale(sale) && ' · Kitchen'}
          {sale.offline && ' · Offline'}
        </>
      }
      actions={actions}
      overflow={!isEditing && (
        <OverflowMenu
          label="Sale actions"
          size="sm"
          items={[
            { label: 'Edit sale', icon: <Edit3 aria-hidden />, onSelect: onStartEditing, hidden: !canEdit },
            { label: 'Flag for review', icon: <Flag aria-hidden />, onSelect: () => setFlagging(true), hidden: !canFlag },
            { label: 'Void sale', icon: <Trash2 aria-hidden />, destructive: true, onSelect: () => setShowVoidConfirm(true), hidden: !canVoid },
          ]}
        />
      )}
      stats={[
        { label: 'Amount', value: formatMoney(sale.amount) },
        { label: 'Paid', value: formatMoney(voided ? 0 : paid), tone: !voided && balance <= 0 ? 'good' : 'default' },
        { label: 'Balance', value: formatMoney(voided ? 0 : balance), tone: voided || balance <= 0 ? 'default' : status === 'Overdue' ? 'danger' : 'warning' },
        { label: 'Date', value: formatDate(sale.date) },
      ]}
      tabs={isEditing ? undefined : {
        items: [
          { id: 'overview', label: 'Overview' },
          { id: 'delivery', label: 'Delivery' },
          { id: 'history', label: 'History', count: customerSalesHistory.length },
        ],
        value: detailTab,
        onChange: setDetailTab,
      }}
    >
      <div className="space-y-6">
        {locked && <p className="rounded-md bg-muted/60 px-3 py-2 text-sm text-muted-foreground">{lockedSaleMessage(sale)}</p>}
        {sale.offline && (
          <p className="rounded-md bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
            Made on the till while it was offline{sale.recordedAt ? ` on ${formatDateTime(sale.recordedAt)}` : ''}; it reached SalesOS{sale.syncedAt ? ` on ${formatDateTime(sale.syncedAt)}` : ' later'}.
          </p>
        )}

        {!!sale.dateChanges?.length && (
          <ul className="space-y-1 rounded-md bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
            {sale.dateChanges.map((c) => (
              <li key={c.at}>Date changed from {formatDate(c.from)} to {formatDate(c.to)}{c.byName ? `, approved by ${c.byName}` : ''} on {formatDate(c.at)}.</li>
            ))}
          </ul>
        )}

        {underReview && review && (
          <section aria-labelledby="sale-review-title" className="space-y-2 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
            <h3 id="sale-review-title" className="font-semibold">Flagged for review</h3>
            {review.offlineChecks.length ? <OfflineChecks checks={review.offlineChecks} /> : <p><span className="font-medium">{review.reasonLabel}.</span> {review.note}</p>}
            <p className="text-muted-foreground">
              Advised: {review.advised.label}{review.advised.customerName ? `: ${review.advised.customerName}` : ''}{review.advised.saleDate ? `: ${formatDate(review.advised.saleDate)}` : ''}. Raised by {review.raisedByName} on {formatDate(review.raisedAt)}.
              {' '}This sale cannot be edited or voided until a reviewer decides.
            </p>
            {(review.canDecide || review.raisedByMe) && (
              review.kind === 'credit' ? (
                <Link href={`/credits?review=${review.id}`} className="inline-block font-medium text-primary hover:underline">Open the review</Link>
              ) : (
                <RowAction onClick={() => setReviewing(true)}>Open the review</RowAction>
              )
            )}
          </section>
        )}

        {showVoidConfirm && canVoid && (
          <div role="alertdialog" aria-labelledby="void-sale-title" className="rounded-xl border border-destructive/30 bg-destructive/10 p-4">
            <p id="void-sale-title" className="mb-3 text-sm font-medium text-destructive">Void this sale? This reverses customer stats and marks the sale as voided.</p>
            <div className="flex gap-2">
              <Button size="control" type="button" onClick={onVoidSale} loading={voidingSale} variant="destructive-solid" className="h-8">Yes, void sale</Button>
              <button type="button" onClick={() => setShowVoidConfirm(false)} className="h-8 rounded-md border bg-background px-3 text-sm font-medium hover:bg-muted">Keep sale</button>
            </div>
          </div>
        )}

        {!voided && balance > 0 && !isEditing && (
          <p className="text-sm text-muted-foreground">
            {formatMoney(balance)} {credit?.archived ? 'owed, archived' : 'outstanding'}{dueDate ? `, due ${formatDate(dueDate)}` : ''}.{' '}
            <Link href={creditHref} className="font-medium text-primary hover:underline">Open credit</Link>
          </p>
        )}

        <SaleDetailTabContent {...props} detailTab={isEditing ? 'overview' : detailTab} />
      </div>
      {flagging && <FlagSaleForm sale={sale} credit={creditOwed != null ? { dueDate: credit?.dueDate } : null} onClose={() => setFlagging(false)} />}
      {reviewing && <CreditReviewDrawer fromSale saleId={sale.id} onClose={() => setReviewing(false)} />}
    </EntityDrawer>
  );
}
