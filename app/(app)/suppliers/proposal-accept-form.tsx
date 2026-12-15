'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useAcceptProposal } from '@/hooks/use-proposals';
import { useHubs, useInventory } from '@/hooks/use-queries';
import { isConflict } from '@/lib/api';
import { hubOptionLabel } from '@/lib/api-mappers';
import { formatMoney } from '@/lib/format';
import { PRODUCT_CATEGORIES } from '@/lib/product-categories';
import { acceptError, type ProductProposal } from '@/lib/product-proposals';
import { FilterSelect } from '@/components/filter-select';
import { FormField, FormSection, FormSheet, Segmented } from '@/components/app';
import { ProductImageEditor, productImagePayload, type ImageDraft } from '@/components/product-image-editor';
import { CommissionSplit, perUnit } from '@/components/product-proposal-parts';
import { Input } from '@/components/ui/input';

const num = (v: string) => (v === '' ? undefined : Number(v));
const markup = (cost: number, sell?: number) => (sell && sell > 0 && cost > 0 ? Math.round(((sell - cost) / cost) * 1000) / 10 : null);

/**
 * Accept an offered product: create it with no stock, or (pay up front only) link it to one we already sell. The
 * supplier's price, unit, commission rate and credit choice are shown, not editable: changing them needs their say.
 */
export function ProposalAcceptForm({ proposal: p, onClose, onDone }: Readonly<{ proposal: ProductProposal; onClose: () => void; onDone: () => void }>) {
  const accept = useAcceptProposal();
  const { data: hubs = [] } = useHubs();
  const { data: inventory = [] } = useInventory();
  const partner = p.terms === 'partner';
  const d = p.details;
  const per = perUnit(d.unit);
  const cartons = d.unit === 'Cartons';
  const activeHubs = hubs.filter((h) => h.isActive);
  const owned = inventory.filter((i) => !i.partnerSupplierId && i.isActive !== false).sort((a, b) => a.name.localeCompare(b.name));
  const ownedSkus = [...new Map(owned.map((i) => [i.sku, i])).values()];

  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [f, setF] = useState<{ name: string; category: string; hubId?: string; minStock?: number; sellingPrice?: number; sellingKgPrice?: number; existingProductId?: string; compareWithSku?: string }>({ name: d.name, category: d.category });
  const [image, setImage] = useState<ImageDraft>();
  const [uploading, setUploading] = useState(false);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const hubId = f.hubId ?? (activeHubs.length === 1 ? activeHubs[0].id : undefined);

  const existing = mode === 'existing';
  const disabledReason = existing
    ? (f.existingProductId ? null : 'Choose the product we already sell')
    : !f.name.trim() ? 'Enter the product name' : acceptError(p.terms, d.unit, { hubId, sellingPrice: f.sellingPrice, sellingKgPrice: f.sellingKgPrice })?.replace(/\.$/, '') ?? null;
  const m = partner ? null : markup(d.price, f.sellingPrice);

  const submit = async () => {
    setUploading(true);
    try {
      const photo = existing ? {} : await productImagePayload(image, { hubId }, () => {}) as { image_url?: string | null; image_upload_token?: string };
      await accept.mutateAsync({
        id: p.id, version: p.version,
        ...(existing ? { existingProductId: f.existingProductId } : {
          hubId, name: f.name.trim(), category: f.category, minStock: f.minStock,
          ...(partner ? { compareWithSku: f.compareWithSku } : { sellingPrice: f.sellingPrice, sellingKgPrice: cartons ? f.sellingKgPrice : undefined }),
          ...('image_url' in photo ? { imageUrl: photo.image_url } : {}),
          ...(photo.image_upload_token ? { imageUploadToken: photo.image_upload_token } : {}),
        }),
      });
      toast.success(existing ? `${d.name} accepted and linked to a product you sell.` : `${f.name.trim()} accepted. It is in Inventory with no stock yet.`);
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'That did not save. Try again.');
      // A changed or already answered offer must be reviewed again; any other failure keeps what was typed.
      if (isConflict(e)) onClose();
    } finally {
      setUploading(false);
    }
  };

  return (
    <FormSheet
      title={`Accept ${d.name}`}
      description={`${p.supplierName} is told by email as soon as you accept.`}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel="Accept product"
      disabledReason={disabledReason}
      submitting={accept.isPending || uploading}
      preview={!existing && m != null ? <>They charge {formatMoney(d.price)}, we sell at {formatMoney(f.sellingPrice)}: {m}% markup.</> : undefined}
    >
      {!partner && (
        <Segmented
          label="How to accept it" value={mode} onChange={setMode}
          options={[{ id: 'new', label: 'Create a new product' }, { id: 'existing', label: 'We already sell it' }]}
        />
      )}
      <FormSection title="What they offered" description={partner ? 'Agreed with the partner, so these can only change if you request changes.' : 'Their price now. Record the real price on each purchase.'}>
        <dl className="grid grid-cols-2 gap-3 rounded-xl border bg-muted/20 p-3 text-sm">
          <div><dt className="text-xs text-muted-foreground">{partner ? 'Shelf price' : 'Their price to us'}</dt><dd className="font-medium tabular-nums">{formatMoney(d.price)} per {per}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Sold by</dt><dd className="font-medium">{d.unit}{d.cartonWeight ? `, ${d.cartonWeight} kg each` : ''}</dd></div>
          {partner && <div><dt className="text-xs text-muted-foreground">Commission rate</dt><dd className="font-medium tabular-nums">{d.commissionPct}%</dd></div>}
          {partner && <div><dt className="text-xs text-muted-foreground">Credit sales</dt><dd className="font-medium">{d.allowCredit ? 'Agreed' : 'Not agreed'}</dd></div>}
          {partner && d.kgPrice != null && <div><dt className="text-xs text-muted-foreground">Shelf price by weight</dt><dd className="font-medium tabular-nums">{formatMoney(d.kgPrice)} per kg</dd></div>}
          {partner && <dd className="col-span-2 text-xs text-muted-foreground tabular-nums"><CommissionSplit details={d} side="staff" partner={p.supplierName} /></dd>}
        </dl>
      </FormSection>

      {existing ? (
        <FormSection title="Product we already sell" description={`Purchases from ${p.supplierName} are recorded against it. ${p.supplierName} is not told which product it is.`}>
          <FormField label="Product" htmlFor="accept-existing" required>
            <FilterSelect
              id="accept-existing" value={f.existingProductId ?? 'none'} onChange={(v) => set({ existingProductId: v === 'none' ? undefined : v })}
              options={[{ value: 'none', label: 'Choose a product' }, ...owned.map((i) => ({ value: i.id, label: `${i.name} (${i.sku}, ${i.location})` }))]}
            />
          </FormField>
        </FormSection>
      ) : (
        <>
          {!partner && (
            <FormSection title="Our price">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label={`We sell at, per ${per} (₦)`} htmlFor="accept-price" required>
                  <Input id="accept-price" type="number" inputMode="decimal" min={0} step="0.01" value={f.sellingPrice ?? ''} onChange={(e) => set({ sellingPrice: num(e.target.value) })} data-autofocus />
                </FormField>
                {cartons && (
                  <FormField label="We sell at, per kg (₦)" htmlFor="accept-kg-price" required hint="For customers who buy by weight.">
                    <Input id="accept-kg-price" type="number" inputMode="decimal" min={0} step="0.01" value={f.sellingKgPrice ?? ''} onChange={(e) => set({ sellingKgPrice: num(e.target.value) })} />
                  </FormField>
                )}
              </div>
            </FormSection>
          )}
          <FormSection title="In our stock list">
            <FormField label="Product name" htmlFor="accept-name" required hint="What staff and customers see.">
              <Input id="accept-name" value={f.name} onChange={(e) => set({ name: e.target.value })} />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Category" htmlFor="accept-category" required>
                <FilterSelect id="accept-category" value={f.category} onChange={(v) => set({ category: v })} options={PRODUCT_CATEGORIES.map((c) => ({ value: c, label: c }))} />
              </FormField>
              <FormField label="Location" htmlFor="accept-hub" required>
                <FilterSelect id="accept-hub" value={hubId ?? 'none'} onChange={(v) => set({ hubId: v === 'none' ? undefined : v })} options={[{ value: 'none', label: 'Choose a location' }, ...activeHubs.map((h) => ({ value: h.id, label: hubOptionLabel(h) }))]} />
              </FormField>
              <FormField label={`Minimum stock (${d.unit})`} htmlFor="accept-min" hint="Optional. Below this it shows as low.">
                <Input id="accept-min" type="number" inputMode="decimal" min={0} value={f.minStock ?? ''} onChange={(e) => set({ minStock: num(e.target.value) })} />
              </FormField>
              {partner && (
                <FormField label="Compare with" htmlFor="accept-compare" hint="Optional. A product we buy, so the partner sees how their price compares.">
                  <FilterSelect id="accept-compare" value={f.compareWithSku ?? 'none'} onChange={(v) => set({ compareWithSku: v === 'none' ? undefined : v })} options={[{ value: 'none', label: 'None' }, ...ownedSkus.map((i) => ({ value: i.sku, label: `${i.name} (${i.sku})` }))]} />
                </FormField>
              )}
            </div>
            <ProductImageEditor saved={d.imageUrl} draft={image} onChange={setImage} />
          </FormSection>
        </>
      )}
    </FormSheet>
  );
}
