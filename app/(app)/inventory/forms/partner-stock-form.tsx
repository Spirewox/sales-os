'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import type { InventoryItem } from '@/types';
import { useRecordStockMove } from '@/hooks/use-queries';
import { FilterSelect } from '@/components/filter-select';
import { DateField, FormField, FormSection, FormSheet } from '@/components/app';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { formatMoney } from '@/lib/format';
import { lagosDay } from '@/lib/period';
import { RETURN_REASONS, partnerStockMove, shelfUnitPrice } from '@/lib/partner-suppliers';
import type { RequestConfirm } from '../inventory-utils';
import { ProductField } from './form-bits';

/**
 * Receive stock from a partner (it carries no cost: we pay for it when it sells) or return stock to them.
 * Opened from a partner product with the product fixed, or from a partner supplier with a picker of their products.
 */
export function PartnerStockForm({ mode, items, initial, onClose, requestConfirm }: Readonly<{
  mode: 'receive' | 'return';
  /** The partner products that may be picked. */
  items: InventoryItem[];
  initial: InventoryItem | null;
  onClose: () => void;
  requestConfirm: RequestConfirm;
}>) {
  const record = useRecordStockMove();
  const [product, setProduct] = useState<InventoryItem | null>(initial);
  const [qty, setQty] = useState('');
  const [expiry, setExpiry] = useState('');
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const receiving = mode === 'receive';
  const partner = product?.partnerSupplierName || 'the partner';

  const result = product ? partnerStockMove(mode, product, { quantity: Number(qty), expiryDate: expiry, date, reason, notes }) : null;
  const disabledReason = !product ? 'Choose a product' : result && 'error' in result ? result.error : null;

  const submit = () => {
    if (!product || !result || 'error' in result) return;
    const { payload } = result;
    const units = `${Math.abs(payload.quantity)} ${product.unitOfMeasure}`;
    const after = Math.round(((product.currentStock || 0) + payload.quantity) * 100) / 100;
    requestConfirm({
      title: receiving ? 'Review stock received' : 'Review return',
      subtitle: product.name,
      rows: [
        { label: 'Partner', value: partner },
        { label: 'Product', value: `${product.name} (${product.sku})` },
        { label: receiving ? 'Received' : 'Returned', value: units },
        { label: 'Shelf price', value: `${formatMoney(shelfUnitPrice(product))} per ${product.unitOfMeasure}` },
        ...(receiving ? [{ label: 'Cost', value: 'None. Paid monthly when it sells' }] : [{ label: 'Reason', value: reason }]),
        { label: 'Stock after', value: `${after} ${product.unitOfMeasure}` },
      ],
      confirmLabel: receiving ? 'Confirm stock received' : 'Confirm return',
      run: () => record.mutate(payload, {
        onSuccess: () => { toast.success(receiving ? `${units} received from ${partner}.` : `${units} returned to ${partner}.`); onClose(); },
        onError: (err) => toast.error(err.message),
      }),
    });
  };

  return (
    <FormSheet
      title={receiving ? 'Receive from partner' : 'Return to partner'}
      description={receiving ? 'Partner stock carries no cost. We pay the partner the shelf price less commission when it sells.' : 'Stock going back to the partner is not paid for.'}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={receiving ? 'Review stock received' : 'Review return'}
      submitting={record.isPending}
      disabledReason={disabledReason}
    >
      <FormSection title="Stock">
        <ProductField id="partner-stock-product" items={items} product={product} locked={!!initial} onChange={setProduct} />
        <FormField label={`Quantity${product ? ` (${product.unitOfMeasure})` : ''}`} htmlFor="partner-stock-qty" required hint={!receiving && product ? `${product.currentStock} ${product.unitOfMeasure} on hand.` : undefined}>
          <Input id="partner-stock-qty" type="number" inputMode="decimal" min={0} step="0.01" value={qty} onChange={(e) => setQty(e.target.value)} data-autofocus />
        </FormField>
        {receiving ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Delivered on" htmlFor="partner-stock-date">
              <DateField id="partner-stock-date" value={date} max={lagosDay()} onChange={setDate} />
            </FormField>
            <FormField label="Expiry date" htmlFor="partner-stock-expiry">
              <DateField id="partner-stock-expiry" value={expiry} onChange={setExpiry} />
            </FormField>
          </div>
        ) : (
          <FormField label="Why it is going back" htmlFor="partner-stock-reason" required>
            <FilterSelect
              id="partner-stock-reason"
              value={reason || 'none'}
              onChange={(v) => setReason(v === 'none' ? '' : v)}
              options={[{ value: 'none', label: 'Choose a reason' }, ...RETURN_REASONS.map((r) => ({ value: r, label: r }))]}
            />
          </FormField>
        )}
        <FormField label="Notes" htmlFor="partner-stock-notes">
          <Textarea id="partner-stock-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </FormField>
      </FormSection>
    </FormSheet>
  );
}
