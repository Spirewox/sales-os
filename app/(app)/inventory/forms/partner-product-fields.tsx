'use client';

import { FilterSelect } from '@/components/filter-select';
import { FormField, FormSection } from '@/components/app';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { InventoryItem } from '@/types';
import { DEFAULT_COMMISSION, productCommissionError } from '@/lib/partner-suppliers';

export type PartnerProductDraft = { commissionPct?: number; allowCredit?: boolean; compareWithSku?: string };

/**
 * The partner terms of one product: its own commission (blank uses the partner's), whether the partner agreed to
 * credit sales, and an owned product to compare its price with. Shown when the product's supplier is a partner.
 */
export function PartnerProductFields({ idPrefix, partnerName, partnerCommission, value, onChange, owned }: Readonly<{
  idPrefix: string;
  partnerName: string;
  partnerCommission?: number;
  value: PartnerProductDraft;
  onChange: (next: PartnerProductDraft) => void;
  /** Products we own, for Compare with. */
  owned: Pick<InventoryItem, 'sku' | 'name'>[];
}>) {
  const rate = partnerCommission ?? DEFAULT_COMMISSION;
  const error = productCommissionError(value.commissionPct);
  const skus = [...new Map(owned.filter((p) => p.sku).map((p) => [p.sku, p])).values()].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <FormSection title="Partner terms" description={`${partnerName} owns this stock. We pay them the shelf price less commission, monthly, for what sells.`}>
      <FormField label="Commission for this product (%)" htmlFor={`${idPrefix}-commission`} hint={`Leave blank to use ${partnerName}'s ${rate}%.`} error={error}>
        <Input
          id={`${idPrefix}-commission`} type="number" inputMode="decimal" min={15} max={100} step={0.5} placeholder={String(rate)}
          value={value.commissionPct ?? ''} aria-invalid={!!error || undefined}
          onChange={(e) => onChange({ ...value, commissionPct: e.target.value === '' ? undefined : Number(e.target.value) })}
        />
      </FormField>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p id={`${idPrefix}-credit-label`} className="text-sm font-medium">Partner allows credit sales</p>
          <p className="text-xs text-muted-foreground">Turn on only for bulk products {partnerName} agreed can be sold on credit.</p>
        </div>
        <Switch checked={value.allowCredit === true} onCheckedChange={(on) => onChange({ ...value, allowCredit: on })} aria-labelledby={`${idPrefix}-credit-label`} />
      </div>
      <FormField label="Compare with (optional)" htmlFor={`${idPrefix}-compare`} hint="A product we buy, so the partner can see how their price compares.">
        <FilterSelect
          id={`${idPrefix}-compare`}
          value={value.compareWithSku || 'none'}
          onChange={(v) => onChange({ ...value, compareWithSku: v === 'none' ? undefined : v })}
          options={[{ value: 'none', label: 'None' }, ...skus.map((p) => ({ value: p.sku, label: `${p.name} (${p.sku})` }))]}
        />
      </FormField>
    </FormSection>
  );
}
