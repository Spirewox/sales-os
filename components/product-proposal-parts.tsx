'use client';

import type { ReactNode } from 'react';
import { formatCount, formatDateTime, formatMoney } from '@/lib/format';
import { canSplit, commissionSplit, type ProposalChange, type ProposalDetails, type ProposalEvent, type ProposalEventKind } from '@/lib/product-proposals';
import type { SupplierTerms } from '@/lib/partner-suppliers';
import { SkuPhoto } from '@/components/product-image-editor';

/** "carton" for Cartons, "kg" for Kg: the unit after "per". */
export const perUnit = (unit: string) => ({ Cartons: 'carton', Units: 'unit', Kg: 'kg', Liters: 'litre', ml: 'ml' })[unit] ?? 'unit';

/** One line with what the partner earns and Fudfarmer keeps on a unit; nothing until price and rate are valid. */
export function CommissionSplit({ details, side, partner }: Readonly<{ details: Partial<ProposalDetails>; side: 'supplier' | 'staff'; partner?: string }>) {
  if (!canSplit(details)) return null;
  const { earns, keeps } = commissionSplit(details.price, details.commissionPct);
  return side === 'supplier'
    ? <>At {formatMoney(details.price)} and {details.commissionPct}%, you earn {formatMoney(earns)} and Fudfarmer keeps {formatMoney(keeps)}.</>
    : <>At {formatMoney(details.price)} and {details.commissionPct}%, {partner ?? 'the partner'} earns {formatMoney(earns)} and we keep {formatMoney(keeps)}.</>;
}

function Row({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="grid grid-cols-5 gap-3 py-2">
      <dt className="col-span-2 text-muted-foreground">{label}</dt>
      <dd className="col-span-3 min-w-0 break-words tabular-nums">{children}</dd>
    </div>
  );
}

/** Everything the supplier gave about a product, as a photo and a two-column list. */
export function ProposalDetailsList({ details: d, terms, side, priceLabel }: Readonly<{ details: ProposalDetails; terms: SupplierTerms; side: 'supplier' | 'staff'; priceLabel?: string }>) {
  const per = perUnit(d.unit);
  const partner = terms === 'partner';
  return (
    <section aria-label="Product details" className="space-y-3">
      <h3 className="text-sm font-semibold">Details</h3>
      {d.imageUrl && <SkuPhoto url={d.imageUrl} className="size-24" />}
      <dl className="divide-y rounded-xl border px-3 text-sm">
        <Row label="Category">{d.category}</Row>
        <Row label="Sold by">{d.unit}{d.cartonWeight ? `, ${formatCount(d.cartonWeight)} kg each` : ''}</Row>
        <Row label={priceLabel ?? (partner ? 'Shelf price' : side === 'supplier' ? 'Your price to Fudfarmer' : 'Their price to us')}>{formatMoney(d.price)} per {per}</Row>
        {partner && d.kgPrice != null && <Row label="Shelf price by weight">{formatMoney(d.kgPrice)} per kg</Row>}
        {partner && <Row label="Commission rate">{d.commissionPct != null ? `${d.commissionPct}%` : 'Not given'}</Row>}
        {partner && <Row label="Credit sales">{d.allowCredit ? 'Agreed' : 'Not agreed'}</Row>}
        <Row label="Can supply a month">{d.monthlySupply != null ? `${formatCount(d.monthlySupply)} ${d.unit}` : 'Not given'}</Row>
        <Row label={side === 'supplier' ? 'Your note' : 'Their note'}>{d.supplierNote ?? 'None'}</Row>
      </dl>
    </section>
  );
}

/** "Shelf price ₦9,000, was ₦10,000" for each change between two versions. */
export function ProposalChanges({ changes }: Readonly<{ changes: ProposalChange[] }>) {
  return (
    <ul className="space-y-1 text-sm">
      {changes.map((c) => <li key={c.label}>{c.label} <span className="font-medium tabular-nums">{c.to}</span><span className="text-muted-foreground tabular-nums">, was {c.from}</span></li>)}
    </ul>
  );
}

const EVENT: Record<ProposalEventKind, string> = {
  sent: 'Sent for review', edited: 'Edited', resubmitted: 'Sent back for review', changes: 'Changes requested', accepted: 'Accepted', rejected: 'Rejected', withdrawn: 'Withdrawn',
};

/** Every step so far, newest first, with notes, suggested rates and what changed. */
export function ProposalHistory({ history }: Readonly<{ history: ProposalEvent[] }>) {
  return (
    <section aria-label="History" className="space-y-3">
      <h3 className="text-sm font-semibold">History</h3>
      <ol className="space-y-3 border-l pl-4">
        {[...history].reverse().map((h, i) => (
          <li key={`${h.at}-${i}`} className="space-y-1 text-sm">
            <p><span className="font-medium">{EVENT[h.kind]}</span> <span className="text-xs text-muted-foreground">by {h.by}, {formatDateTime(h.at)}</span></p>
            {h.note && <p className="break-words text-muted-foreground">{h.note}</p>}
            {h.suggestedCommission != null && <p className="text-muted-foreground">Suggested commission rate <span className="font-medium text-foreground">{h.suggestedCommission}%</span></p>}
            {h.changes && h.changes.length > 0 && <ProposalChanges changes={h.changes} />}
          </li>
        ))}
      </ol>
    </section>
  );
}
