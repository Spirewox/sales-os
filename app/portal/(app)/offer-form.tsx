'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useLatestOffer, useSaveOffer } from '@/hooks/use-portal';
import { isConflict } from '@/lib/api';
import { DEFAULT_COMMISSION, type SupplierTerms } from '@/lib/partner-suppliers';
import { PRODUCT_CATEGORIES } from '@/lib/product-categories';
import { PROPOSAL_UNITS, canSupplierEdit, cleanDetails, duplicateOfferError, proposalChanges, proposalErrors, type ProposalChange, type PortalProposal, type ProposalDetails } from '@/lib/product-proposals';
import { FilterSelect } from '@/components/filter-select';
import { FormField, FormSection, FormSheet } from '@/components/app';
import { ProductImageEditor, productImagePayload, type ImageDraft } from '@/components/product-image-editor';
import { CommissionSplit, ProposalChanges, perUnit } from '@/components/product-proposal-parts';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

type Draft = Partial<ProposalDetails>;
const num = (v: string) => (v === '' ? undefined : Number(v));

/**
 * Offer a product to Fudfarmer, edit one that is waiting, or answer a change request. A partner sets the shelf price
 * and the commission rate for this product; a pay up front supplier gives the price they charge.
 */
export function OfferForm({ terms, offers, offer: opened, onClose }: Readonly<{ terms: SupplierTerms; offers: PortalProposal[]; offer?: PortalProposal; onClose: () => void }>) {
  const save = useSaveOffer();
  const latest = useLatestOffer();
  // The version being edited. It moves on only when a save is refused, with what changed shown above the form.
  const [offer, setOffer] = useState(opened);
  const [since, setSince] = useState<ProposalChange[]>();
  const partner = terms === 'partner';
  const answering = offer?.status === 'changes';
  const [d, setD] = useState<Draft>(() => (opened
    // Their old price was for the other way of working with us, so they give a new one.
    ? { ...opened.details, ...(opened.termsChanged ? { price: undefined, kgPrice: undefined } : {}) }
    : { allowCredit: false }));
  const [image, setImage] = useState<ImageDraft>();
  const [uploading, setUploading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const set = (p: Draft) => setD((x) => ({ ...x, ...p }));
  const errors = proposalErrors(d, terms);
  if (!errors.name) {
    const dup = duplicateOfferError(offers, d.name ?? '', offer?.id);
    if (dup) errors.name = dup;
  }
  const show = (k: keyof ProposalDetails) => (submitted ? errors[k] ?? null : null);
  const invalid = (k: keyof ProposalDetails) => !!show(k) || undefined;
  const per = perUnit(d.unit ?? '');
  const cartons = d.unit === 'Cartons';

  const submit = async () => {
    setSubmitted(true);
    if (Object.keys(errors).length) return;
    setUploading(true);
    try {
      const photo = await productImagePayload(image, { path: 'portal/product-image-uploads' }, () => {}) as { image_url?: string | null; image_upload_token?: string };
      const details = cleanDetails(d as ProposalDetails, terms);
      if (image) delete details.imageUrl;
      if (photo.image_url) details.imageUrl = photo.image_url;
      await save.mutateAsync({
        details: { ...details, ...(photo.image_upload_token ? { imageUploadToken: photo.image_upload_token } : {}) },
        existing: offer && { id: offer.id, version: offer.version, status: offer.status },
      });
      toast.success(answering ? `${details.name} sent back to Fudfarmer.` : offer ? 'Changes saved.' : `${details.name} sent to Fudfarmer for review.`);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'That did not save. Try again.');
      if (offer && isConflict(e)) {
        const now = latest(offer.id);
        if (!now || !canSupplierEdit(now.status)) { onClose(); return; }
        setSince(proposalChanges(offer.details, now.details, terms));
        setOffer(now);
      }
    } finally {
      setUploading(false);
    }
  };

  const number = (k: 'price' | 'kgPrice' | 'cartonWeight' | 'commissionPct' | 'monthlySupply', extra?: { min?: number; max?: number; step?: string }) => ({
    id: `offer-${k}`, type: 'number', inputMode: 'decimal' as const, min: extra?.min ?? 0, max: extra?.max, step: extra?.step ?? '0.01',
    value: d[k] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ [k]: num(e.target.value) }), 'aria-invalid': invalid(k),
  });

  return (
    <FormSheet
      title={answering ? 'Edit and resubmit' : offer ? 'Edit product' : 'Add product'}
      description={answering ? 'Fudfarmer reviews it again once you send it back.' : offer ? 'You can edit until Fudfarmer has reviewed it.' : 'Tell Fudfarmer about a product you would like to supply. We review it before it goes on sale.'}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={answering ? 'Send back for review' : offer ? 'Save changes' : 'Send for review'}
      submitting={save.isPending || uploading}
      preview={submitted && Object.keys(errors).length > 0
        ? <span role="alert" className="text-destructive">Fill in the fields marked above.</span>
        : partner ? <CommissionSplit details={d} side="supplier" /> : undefined}
    >
      {since && (
        <div role="status" className="space-y-1 rounded-xl border p-3 text-sm">
          <p className="font-medium">{since.length > 0 ? 'Someone else changed this while you were editing' : 'Fudfarmer answered while you were editing'}</p>
          {since.length > 0 && <ProposalChanges changes={since} />}
          <p className="text-muted-foreground">{since.length > 0 ? 'Your edits are kept. Saving now replaces what is there.' : 'Your edits are kept. Read their note, then send it back.'}</p>
        </div>
      )}
      {answering && offer.reviewNote && (
        <div className="rounded-xl border border-warning/40 bg-warning/5 p-3 text-sm">
          <p className="font-medium">What Fudfarmer asked for</p>
          <p className="mt-1 break-words">{offer.reviewNote}</p>
          {partner && offer.suggestedCommission != null && <p className="mt-1">Suggested commission rate: <span className="font-medium">{offer.suggestedCommission}%</span></p>}
        </div>
      )}
      <FormSection title="Product">
        <FormField label="Product name" htmlFor="offer-name" required error={show('name')}>
          <Input id="offer-name" value={d.name ?? ''} onChange={(e) => set({ name: e.target.value })} aria-invalid={invalid('name')} data-autofocus />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Category" htmlFor="offer-category" required error={show('category')}>
            <FilterSelect id="offer-category" value={d.category ?? 'none'} onChange={(v) => set({ category: v === 'none' ? undefined : v })} options={[{ value: 'none', label: 'Choose a category' }, ...PRODUCT_CATEGORIES.map((c) => ({ value: c, label: c }))]} />
          </FormField>
          <FormField label="Sold by" htmlFor="offer-unit" required error={show('unit')}>
            <FilterSelect id="offer-unit" value={d.unit ?? 'none'} onChange={(v) => set({ unit: v === 'none' ? undefined : v })} options={[{ value: 'none', label: 'Choose a unit' }, ...PROPOSAL_UNITS.map((u) => ({ value: u, label: u }))]} />
          </FormField>
        </div>
        {cartons && (
          <FormField label="Carton weight (kg)" htmlFor="offer-cartonWeight" required error={show('cartonWeight')}>
            <Input {...number('cartonWeight')} />
          </FormField>
        )}
      </FormSection>

      <FormSection title={partner ? 'Price and commission' : 'Price'} description={partner ? 'Fudfarmer sells it at your shelf price, keeps the commission, and pays you the rest each month.' : 'What you charge Fudfarmer. Prices are agreed again on each order.'}>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label={partner ? `Shelf price per ${per} (₦)` : `Your price to Fudfarmer, per ${per} (₦)`} htmlFor="offer-price" required error={show('price')}>
            <Input {...number('price')} />
          </FormField>
          {partner && cartons && (
            <FormField label="Shelf price per kg (₦)" htmlFor="offer-kgPrice" required hint="For customers who buy by weight." error={show('kgPrice')}>
              <Input {...number('kgPrice')} />
            </FormField>
          )}
          {partner && (
            <FormField label="Commission rate (%)" htmlFor="offer-commissionPct" required hint={`For this product only, ${DEFAULT_COMMISSION}% or more.`} error={show('commissionPct')}>
              <Input {...number('commissionPct', { min: DEFAULT_COMMISSION, max: 100, step: '0.5' })} />
            </FormField>
          )}
        </div>
        {partner && (
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p id="offer-credit-label" className="text-sm font-medium">We agree to credit sales of this product</p>
              <p className="text-xs text-muted-foreground">Some customers pay later. You are owed for the sale in the month it happens.</p>
            </div>
            <Switch checked={d.allowCredit === true} onCheckedChange={(on) => set({ allowCredit: on })} aria-labelledby="offer-credit-label" />
          </div>
        )}
      </FormSection>

      <FormSection title="More about it">
        <FormField label={`How much you can supply a month${d.unit ? ` (${d.unit})` : ''}`} htmlFor="offer-monthlySupply" hint="Optional." error={show('monthlySupply')}>
          <Input {...number('monthlySupply')} />
        </FormField>
        <FormField label="Note for Fudfarmer" htmlFor="offer-note" hint="Optional. Packing, grades, seasons, or anything we should know.">
          <Textarea id="offer-note" rows={3} value={d.supplierNote ?? ''} onChange={(e) => set({ supplierNote: e.target.value })} />
        </FormField>
        <ProductImageEditor saved={offer?.details.imageUrl} draft={image} onChange={setImage} />
      </FormSection>
    </FormSheet>
  );
}
