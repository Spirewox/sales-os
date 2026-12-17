'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useCreateProduct } from '@/hooks/use-queries';
import { useKitchenCategories, useUnits } from '@/hooks/use-units';
import type { HubScopeFilter } from '@/hooks/use-hub-scope';
import { kitchensOnly } from '@/lib/location-kinds';
import { PRODUCT_CATEGORIES } from '@/lib/product-categories';
import { FilterSelect } from '@/components/filter-select';
import { Switch } from '@/components/ui/switch';
import { FormField, FormSection, FormSheet } from '@/components/app';
import { Input } from '@/components/ui/input';
import { fmtMoney, roundMoney2, type RequestConfirm } from '../inventory-utils';

/**
 * Add an item to a Kitchen's stock. Kitchen-only items (spices, oil, packaging) are never sold
 * and use the kitchen categories; an item the Outlets also stock, such as chicken, is not
 * Kitchen-only and keeps the Outlet categories so a request from an Outlet lands on it.
 */
export function KitchenItemForm({ hubScope, onClose, requestConfirm }: Readonly<{
  hubScope: HubScopeFilter;
  onClose: () => void;
  requestConfirm: RequestConfirm;
}>) {
  const createProduct = useCreateProduct();
  const kitchens = kitchensOnly(hubScope.activeHubs);
  const { data: units = [] } = useUnits();
  const { data: kitchenCategories = [] } = useKitchenCategories();
  const picked = kitchens.find((h) => h.name === hubScope.filterHub) ?? kitchens[0];

  const [hubId, setHubId] = useState(picked?.id ?? '');
  const [name, setName] = useState('');
  const [kitchenOnly, setKitchenOnly] = useState(true);
  const [category, setCategory] = useState('');
  const [unit, setUnit] = useState('Kg');
  const [sizeQty, setSizeQty] = useState('');
  const [sizeUnit, setSizeUnit] = useState('Kg');
  const [minStock, setMinStock] = useState('');
  const [opening, setOpening] = useState('');
  const [unitCost, setUnitCost] = useState('');

  const activeUnits = units.filter((u) => u.is_active);
  const unitKind = activeUnits.find((u) => u.name === unit)?.kind;
  const isCount = unitKind === 'count';
  const measureUnits = activeUnits.filter((u) => u.kind !== 'count');
  const categories = kitchenOnly
    ? kitchenCategories.filter((c) => c.is_active).map((c) => c.name)
    : PRODUCT_CATEGORIES.map(String);
  const categoryValue = categories.includes(category) ? category : 'none';
  const openingQty = Number(opening) || 0;
  const cost = Number(unitCost) || 0;
  const size = Number(sizeQty) || 0;

  const disabledReason = !hubId
    ? 'Choose a Kitchen'
    : !name.trim()
      ? 'Name the item'
      : categoryValue === 'none'
        ? 'Choose a category'
        : openingQty > 0 && !(cost > 0)
          ? 'Give the opening stock a unit cost'
          : null;

  const submit = () => {
    const kitchenName = kitchens.find((k) => k.id === hubId)?.name ?? '';
    const payload = {
      name: name.trim(),
      category,
      unit_of_measure: unit,
      hub_id: hubId,
      kitchen_only: kitchenOnly,
      ...(isCount && size > 0 ? { size_qty: size, size_unit: sizeUnit } : {}),
      min_stock_level: Number(minStock) || 0,
      current_stock: openingQty,
      avg_unit_cost: roundMoney2(cost),
      base_selling_price: 0,
    };
    requestConfirm({
      title: 'Review and add',
      subtitle: payload.name,
      rows: [
        { label: 'Kitchen', value: kitchenName },
        { label: 'Kitchen-only', value: kitchenOnly ? 'Yes, never sold' : 'No, Outlets stock it too' },
        { label: 'Category', value: category },
        { label: 'Unit', value: isCount && size > 0 ? `${unit} of ${size} ${sizeUnit}` : unit },
        { label: 'Opening stock', value: `${openingQty} ${unit}` },
        { label: 'Unit cost', value: `₦${fmtMoney(payload.avg_unit_cost)}` },
      ],
      confirmLabel: 'Add item',
      run: async () => {
        try {
          const created = await createProduct.mutateAsync(payload);
          onClose();
          toast.success(created?.sku ? `${payload.name} added (${created.sku})` : `${payload.name} added`);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Could not add the item.');
        }
      },
    });
  };

  return (
    <FormSheet
      title="Add Kitchen item"
      description="Stock the Kitchen cooks from. Purchases, waste and requests work as they do at an Outlet."
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Review item"
      submitting={createProduct.isPending}
      disabledReason={disabledReason}
    >
      <FormSection title="Item">
        {kitchens.length > 1 && (
          <FormField label="Kitchen" htmlFor="kitem-kitchen" required>
            <FilterSelect id="kitem-kitchen" value={hubId} onChange={setHubId} options={kitchens.map((k) => ({ value: k.id, label: k.name }))} />
          </FormField>
        )}
        <FormField label="Name" htmlFor="kitem-name" required>
          <Input id="kitem-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        </FormField>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <p id="kitem-only-label" className="text-sm font-medium">Kitchen-only</p>
            <p className="text-xs text-muted-foreground">Never sold and never sent to an Outlet. Turn off for goods the Outlets also stock.</p>
          </div>
          <Switch checked={kitchenOnly} onCheckedChange={(v) => { setKitchenOnly(v); setCategory(''); }} aria-labelledby="kitem-only-label" />
        </div>
        <FormField label="Category" htmlFor="kitem-category" required hint={kitchenOnly ? 'Kitchen categories are set in Settings → Units.' : undefined}>
          <FilterSelect
            id="kitem-category"
            value={categoryValue}
            onChange={setCategory}
            options={[{ value: 'none', label: 'Choose a category' }, ...categories.map((c) => ({ value: c, label: c }))]}
          />
        </FormField>
      </FormSection>

      <FormSection title="Measure">
        <FormField label="Stock unit" htmlFor="kitem-unit" hint="Recipes can use any unit that converts to this one.">
          <FilterSelect id="kitem-unit" value={unit} onChange={setUnit} options={activeUnits.map((u) => ({ value: u.name, label: u.name }))} />
        </FormField>
        {isCount && (
          <div className="grid grid-cols-2 gap-3">
            <FormField label={`One ${unit} holds`} htmlFor="kitem-size" hint="Leave blank if it has no fixed size.">
              <Input id="kitem-size" type="number" inputMode="decimal" min={0} step="any" value={sizeQty} onChange={(e) => setSizeQty(e.target.value)} />
            </FormField>
            <FormField label="Size unit" htmlFor="kitem-size-unit">
              <FilterSelect id="kitem-size-unit" value={sizeUnit} onChange={setSizeUnit} options={measureUnits.map((u) => ({ value: u.name, label: u.name }))} />
            </FormField>
          </div>
        )}
        <FormField label="Reorder at" htmlFor="kitem-min" hint={`Flag the item as low at this many ${unit}.`}>
          <Input id="kitem-min" type="number" inputMode="decimal" min={0} step="any" value={minStock} onChange={(e) => setMinStock(e.target.value)} />
        </FormField>
      </FormSection>

      <FormSection title="Opening stock">
        <div className="grid grid-cols-2 gap-3">
          <FormField label={`Quantity (${unit})`} htmlFor="kitem-opening" hint="What is on the shelf today.">
            <Input id="kitem-opening" type="number" inputMode="decimal" min={0} step="any" value={opening} onChange={(e) => setOpening(e.target.value)} />
          </FormField>
          <FormField label={`Cost per ${unit} (₦)`} htmlFor="kitem-cost">
            <Input id="kitem-cost" type="number" inputMode="decimal" min={0} step="any" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
          </FormField>
        </div>
      </FormSection>
    </FormSheet>
  );
}
