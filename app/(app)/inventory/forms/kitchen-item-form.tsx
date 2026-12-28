'use client';

import { useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ChevronDown, X } from 'lucide-react';
import { useCreateProduct, useOutletProducts, type OutletProduct } from '@/hooks/use-queries';
import { useKitchenCategories, useUnits } from '@/hooks/use-units';
import type { HubScopeFilter } from '@/hooks/use-hub-scope';
import { kitchensOnly } from '@/lib/location-kinds';
import { cn } from '@/lib/utils';
import { FilterSelect } from '@/components/filter-select';
import { FormField, FormSection, FormSheet, Segmented } from '@/components/app';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fmtMoney, roundMoney2, type RequestConfirm } from '../inventory-utils';

type Source = 'outlet' | 'own';

const SOURCES = [
  { id: 'outlet', label: 'From an Outlet product' },
  { id: 'own', label: 'Kitchen’s own item' },
] as const;

const outletKey = (p: OutletProduct) => `${p.category}|${p.name}`;
const sizeLabel = (unit: string, sizeQty?: number, sizeUnit?: string, cartonWeight?: number) =>
  sizeQty && sizeUnit ? `${unit} of ${sizeQty} ${sizeUnit}` : cartonWeight && unit === 'Cartons' ? `${unit} of ${cartonWeight} Kg` : unit;

/**
 * Add an item to a Kitchen's stock, in one of two ways. Goods taken from our Outlets are picked from the
 * Outlet products, so the item keeps the Outlet's exact name and category and a request an Outlet
 * fulfils lands on it, converted when the Kitchen stocks it in another unit of the same kind (g for Kg). Goods bought elsewhere or not sold at the Outlets (yam, spices, gas) are the
 * Kitchen's own Kitchen-only items, with a kitchen category.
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
  const outletProducts = useOutletProducts();
  const picked = kitchens.find((h) => h.name === hubScope.filterHub) ?? kitchens[0];

  const [hubId, setHubId] = useState(picked?.id ?? '');
  const [source, setSource] = useState<Source>('outlet');
  const [productKey, setProductKey] = useState('');
  const [outletUnit, setOutletUnit] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [unit, setUnit] = useState('Kg');
  const [sizeQty, setSizeQty] = useState('');
  const [sizeUnit, setSizeUnit] = useState('Kg');
  const [minStock, setMinStock] = useState('');
  const [opening, setOpening] = useState('');
  const [unitCost, setUnitCost] = useState('');

  const fromOutlet = source === 'outlet';
  const product = fromOutlet ? outletProducts.data?.find((p) => outletKey(p) === productKey) : undefined;
  const activeUnits = units.filter((u) => u.is_active);
  const ownUnit = unit;
  // Goods the Outlets weigh or measure can be stocked in another unit of that kind (g for Kg). Transfers convert.
  const productUnit = activeUnits.find((u) => u.name === product?.unitOfMeasure);
  const productUnits = productUnit && productUnit.kind !== 'count' ? activeUnits.filter((u) => u.kind === productUnit.kind) : [];
  const pickedUnit = productUnits.find((u) => u.name === outletUnit) ?? productUnit;
  const stockUnit = fromOutlet ? pickedUnit?.name ?? product?.unitOfMeasure ?? '' : ownUnit;
  const isCount = activeUnits.find((u) => u.name === ownUnit)?.kind === 'count';
  const measureUnits = activeUnits.filter((u) => u.kind !== 'count');
  const categories = kitchenCategories.filter((c) => c.is_active).map((c) => c.name);
  const categoryValue = categories.includes(category) ? category : 'none';
  const openingQty = Number(opening) || 0;
  const cost = Number(unitCost) || 0;
  const size = Number(sizeQty) || 0;
  const unitsDiffer = fromOutlet && !!product && stockUnit !== product.unitOfMeasure;
  // The cost in the Outlet's unit, so grams priced as kilograms (or the reverse) stand out before saving.
  const outletUnitCost = unitsDiffer && cost > 0 && pickedUnit?.factor && productUnit?.factor
    ? `₦${fmtMoney(roundMoney2((cost * productUnit.factor) / pickedUnit.factor))} per ${product.unitOfMeasure}`
    : null;

  const disabledReason = !hubId
    ? 'Choose a Kitchen'
    : fromOutlet && !product
      ? 'Pick the Outlet product'
      : !fromOutlet && !name.trim()
        ? 'Name the item'
        : !fromOutlet && categoryValue === 'none'
          ? 'Choose a category'
          : openingQty > 0 && !(cost > 0)
            ? 'Give the opening stock a unit cost'
            : null;

  const submit = () => {
    const kitchenName = kitchens.find((k) => k.id === hubId)?.name ?? '';
    const common = { hub_id: hubId, min_stock_level: Number(minStock) || 0, current_stock: openingQty, avg_unit_cost: roundMoney2(cost), base_selling_price: 0 };
    const payload = fromOutlet && product
      ? {
          ...common,
          name: product.name,
          category: product.category,
          unit_of_measure: stockUnit,
          kitchen_only: false,
          ...(product.sizeQty ? { size_qty: product.sizeQty, size_unit: product.sizeUnit } : {}),
          ...(product.cartonWeight ? { carton_weight: product.cartonWeight } : {}),
        }
      : {
          ...common,
          name: name.trim(),
          category,
          unit_of_measure: ownUnit,
          kitchen_only: true,
          ...(isCount && size > 0 ? { size_qty: size, size_unit: sizeUnit } : {}),
        };
    const unitText = fromOutlet && product
      ? sizeLabel(stockUnit, product.sizeQty, product.sizeUnit, unitsDiffer ? undefined : product.cartonWeight)
      : isCount && size > 0 ? `${ownUnit} of ${size} ${sizeUnit}` : ownUnit;
    requestConfirm({
      title: 'Review and add',
      subtitle: payload.name,
      rows: [
        { label: 'Kitchen', value: kitchenName },
        { label: 'Comes from', value: fromOutlet ? unitsDiffer ? `An Outlet product, sold there in ${product?.unitOfMeasure}` : 'An Outlet product, same name and unit' : 'The Kitchen’s own item, never sold' },
        { label: 'Category', value: payload.category },
        { label: 'Unit', value: unitText },
        { label: 'Opening stock', value: `${openingQty} ${payload.unit_of_measure}` },
        { label: 'Unit cost', value: `₦${fmtMoney(payload.avg_unit_cost)} per ${payload.unit_of_measure}${outletUnitCost ? ` (${outletUnitCost})` : ''}` },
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
        <div className="space-y-1.5">
          <Segmented<Source> label="Where the item comes from" value={source} onChange={setSource} options={SOURCES} />
          <p className="text-xs text-muted-foreground">
            {fromOutlet
              ? 'Goods taken from our Outlets keep the Outlet’s name and category.'
              : 'Goods bought elsewhere or not sold at the Outlets, such as yam, spices or gas. Never sold, never sent to an Outlet.'}
          </p>
        </div>

        {fromOutlet ? (
          <>
            <FormField label="Outlet product" htmlFor="kitem-product" required hint={outletProducts.isError ? 'Could not load the Outlet products. Close and try again.' : undefined}>
              <OutletProductPicker id="kitem-product" items={outletProducts.data ?? []} loading={outletProducts.isPending} value={productKey} onChange={(key) => { setProductKey(key); setOutletUnit(''); }} />
            </FormField>
            {product && (
              <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border bg-border text-sm" aria-label="Picked Outlet product">
                <div className="bg-background px-3 py-2"><dt className="text-xs text-muted-foreground">Name</dt><dd className="font-medium">{product.name}</dd></div>
                <div className="bg-background px-3 py-2"><dt className="text-xs text-muted-foreground">Category</dt><dd>{product.category}</dd></div>
                <div className="bg-background px-3 py-2"><dt className="text-xs text-muted-foreground">Outlet unit</dt><dd>{sizeLabel(product.unitOfMeasure, product.sizeQty, product.sizeUnit, product.cartonWeight)}</dd></div>
              </dl>
            )}
          </>
        ) : (
          <>
            <FormField label="Name" htmlFor="kitem-name" required>
              <Input id="kitem-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
            </FormField>
            <FormField label="Category" htmlFor="kitem-category" required hint="Kitchen categories are set in Settings → Units.">
              <FilterSelect
                id="kitem-category"
                value={categoryValue}
                onChange={setCategory}
                options={[{ value: 'none', label: 'Choose a category' }, ...categories.map((c) => ({ value: c, label: c }))]}
              />
            </FormField>
          </>
        )}
      </FormSection>

      <FormSection title="Measure">
        {fromOutlet && product && productUnits.length > 1 && (
          <FormField
            label="Stock unit"
            htmlFor="kitem-outlet-unit"
            hint={unitsDiffer
              ? `Enter every amount in ${stockUnit}. Goods sent from an Outlet in ${product.unitOfMeasure} are converted.`
              : `Enter every amount in ${stockUnit}, or choose the unit the Kitchen counts in.`}
          >
            <FilterSelect id="kitem-outlet-unit" value={stockUnit} onChange={setOutletUnit} options={productUnits.map((u) => ({ value: u.name, label: u.name }))} />
          </FormField>
        )}
        {!fromOutlet && (
          <>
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
          </>
        )}
        <FormField label="Reorder at" htmlFor="kitem-min" hint={stockUnit ? `Flag the item as low at this many ${stockUnit}.` : 'Flag the item as low at this amount.'}>
          <Input id="kitem-min" type="number" inputMode="decimal" min={0} step="any" value={minStock} onChange={(e) => setMinStock(e.target.value)} />
        </FormField>
      </FormSection>

      <FormSection title="Opening stock">
        <div className="grid grid-cols-2 gap-3">
          <FormField label={stockUnit ? `Quantity (${stockUnit})` : 'Quantity'} htmlFor="kitem-opening" hint="What is on the shelf today.">
            <Input id="kitem-opening" type="number" inputMode="decimal" min={0} step="any" value={opening} onChange={(e) => setOpening(e.target.value)} />
          </FormField>
          <FormField label={stockUnit ? `Cost per ${stockUnit} (₦)` : 'Unit cost (₦)'} htmlFor="kitem-cost" hint={outletUnitCost ? `Same as ${outletUnitCost}.` : undefined}>
            <Input id="kitem-cost" type="number" inputMode="decimal" min={0} step="any" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
          </FormField>
        </div>
      </FormSection>
    </FormSheet>
  );
}

/** Searchable list of the Outlet products, by name or category. */
function OutletProductPicker({ id, items, loading, value, onChange }: Readonly<{
  id: string;
  items: OutletProduct[];
  loading: boolean;
  value: string;
  onChange: (key: string) => void;
}>) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const selected = items.find((p) => outletKey(p) === value)?.name ?? '';
  const term = query.trim().toLowerCase();
  const options = items
    .filter((p) => !term || p.name.toLowerCase().includes(term) || p.category.toLowerCase().includes(term))
    .slice(0, 50);

  const pick = (key: string) => {
    onChange(key);
    setQuery('');
    setOpen(false);
  };

  return (
    <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) { setOpen(false); setQuery(''); } }}>
      <Input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder="Search Outlet products by name or category"
        value={open ? query : selected}
        onFocus={() => { setOpen(true); setActive(0); }}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, options.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === 'Enter' && open && options[active]) { e.preventDefault(); pick(outletKey(options[active])); }
          else if (e.key === 'Escape') { setOpen(false); setQuery(''); }
        }}
        className="pr-9"
      />
      {value && !open ? (
        <Button type="button" variant="ghost" size="icon-xs" onClick={() => { onChange(''); inputRef.current?.focus(); }} aria-label="Clear Outlet product" className="absolute top-1/2 right-1.5 -translate-y-1/2">
          <X aria-hidden />
        </Button>
      ) : (
        <ChevronDown size={16} aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground" />
      )}
      {open && (
        <ul id={listId} role="listbox" className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-md border bg-popover py-1 text-sm shadow-md">
          {options.length === 0 ? (
            <li className="px-3 py-2 text-muted-foreground">
              {loading ? 'Loading Outlet products…' : items.length ? 'No Outlet product matches. If the Outlets don’t sell it, add it as the Kitchen’s own item.' : 'No Outlet products yet.'}
            </li>
          ) : (
            options.map((p, i) => {
              const key = outletKey(p);
              return (
                <li
                  key={key}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={key === value}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(key)}
                  onMouseEnter={() => setActive(i)}
                  className={cn('cursor-pointer px-3 py-2', i === active && 'bg-muted', key === value && 'font-medium')}
                >
                  <span className="block">{p.name}</span>
                  <span className="block text-xs text-muted-foreground">{p.category}, {sizeLabel(p.unitOfMeasure, p.sizeQty, p.sizeUnit, p.cartonWeight)}</span>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
