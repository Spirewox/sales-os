'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Archive, ChefHat, Plus, Trash2 } from 'lucide-react';
import { PanelSkeleton } from '@/components/ui/loading-skeletons';
import { DataTable, EmptyState, EntityDrawer, FilterBar, FormSection, FormSheet, StatusBadge, type Column } from '@/components/app';
import { usePermissions } from '@/hooks/use-permissions';
import { useActiveKitchens, useArchiveKitchenRecipe, useIngredientListRetired, useKitchenIngredients, useKitchenRecipe, useKitchenRecipes, useKitchenSettings, useKitchenStockItems, useSaveKitchenRecipe, type RecipeLineInput } from '@/hooks/use-kitchen';
import { useUnitDefs } from '@/hooks/use-units';
import { toStockQuantity, unitsFor } from '@/lib/unit-conversion';
import { FilterSelect } from '@/components/filter-select';
import { Button } from '@/components/ui/button';
import { naira, type KitchenRecipe } from '@/lib/kitchen-types';
import { btnDanger, btnGhost, btnPrimary, btnSecondary, ErrorPanel, Field, inputClass, NumberInput, RowField } from './kitchen-ui';
import { formatStockQuantity } from '@/lib/format-carton-stock';

export function KitchenRecipes({ onShowIngredients }: { onShowIngredients: (filter: 'no_price' | 'stale') => void }) {
  const { can } = usePermissions();
  const canCosts = can('kitchen.view_costs');
  const canEdit = can('kitchen.manage_pricing');
  const [q, setQ] = useState('');
  // Recipes are company-wide; each Kitchen costs them from its own stock.
  const kitchens = useActiveKitchens();
  const [pickedKitchen, setPickedKitchen] = useState('');
  const kitchenId = pickedKitchen || kitchens.data?.[0]?.id;
  const retired = useIngredientListRetired().data === true;
  const recipes = useKitchenRecipes(q.trim() || undefined, { kitchenId });
  const [open, setOpen] = useState<string | 'new' | null>(null);
  const rows = recipes.data ?? [];
  const unpriced = rows.filter((r) => r.unpriced_ingredients?.length).length;
  const rebuild = rows.filter((r) => r.needs_rebuild).length;
  // Price columns follow the configured pricing defaults (company level), not fixed 30% / 100%.
  const settings = useKitchenSettings(undefined, { enabled: canCosts });
  const foodCostPct = settings.data?.defaults.food_cost_pct;
  const packMarkupPct = settings.data?.defaults.markup_packs;
  const hasTargets = foodCostPct != null && foodCostPct > 0 && packMarkupPct != null;
  const priceAtTarget = (r: KitchenRecipe) =>
    hasTargets && r.cost_per_portion != null ? r.cost_per_portion / (foodCostPct / 100) : r.price_at_food_cost;
  const priceAtMarkup = (r: KitchenRecipe) =>
    hasTargets && r.cost_per_portion != null ? r.cost_per_portion * (1 + packMarkupPct / 100) : r.price_at_100_markup;
  const targetLabel = hasTargets ? `At target ${foodCostPct}%` : 'At 30% food cost';
  const markupLabel = hasTargets ? `At pack markup ${packMarkupPct}%` : 'At 100% markup';

  const columns: Column<KitchenRecipe>[] = [
    {
      id: 'name',
      header: 'Recipe',
      mobile: 'title',
      sortValue: (r) => r.name.toLowerCase(),
      cell: (r) => (
        <span className="inline-flex flex-wrap items-center gap-2">
          {r.name}
          {r.needs_rebuild && <StatusBadge tone="warning">Needs rebuilding</StatusBadge>}
          {canCosts && !!r.unpriced_ingredients?.length && <StatusBadge tone="warning">Unpriced items</StatusBadge>}
        </span>
      ),
    },
    { id: 'category', header: 'Category', mobile: 'subtitle', sortValue: (r) => r.category || '', cell: (r) => r.category || '-' },
    { id: 'yield', header: 'Yield', align: 'right', mobile: 'meta', cell: (r) => `${r.yield_qty} ${r.yield_unit}` },
    ...(canCosts
      ? ([
          { id: 'cost', header: 'Cost per portion', align: 'right', mobile: 'value', sortValue: (r) => r.cost_per_portion ?? null, cell: (r) => naira(r.cost_per_portion) },
          { id: 'target', header: targetLabel, align: 'right', hideBelow: 'lg', cell: (r) => naira(priceAtTarget(r)) },
          { id: 'markup', header: markupLabel, align: 'right', hideBelow: 'lg', cell: (r) => naira(priceAtMarkup(r)) },
        ] satisfies Column<KitchenRecipe>[])
      : []),
  ];

  return (
    <div className="space-y-4">
      <FilterBar
        search={{ value: q, onChange: setQ, placeholder: 'Search recipes', label: 'Search recipes' }}
        resultLabel={recipes.data ? `${rows.length} recipe${rows.length === 1 ? '' : 's'}` : undefined}
        filters={(kitchens.data?.length ?? 0) > 1 && (
          <FilterSelect size="compact" ariaLabel="Costed at" value={kitchenId ?? ''} onChange={setPickedKitchen} options={(kitchens.data ?? []).map((k) => ({ value: k.id, label: `Costed at ${k.name}` }))} />
        )}
        trailing={canEdit && <button type="button" className={btnPrimary} onClick={() => setOpen('new')}><Plus size={14} aria-hidden /> New recipe</button>}
      />

      {canCosts && unpriced > 0 && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl border border-warning/40 bg-warning/5 p-3 text-sm">
          <AlertTriangle size={14} aria-hidden className="text-warning" /> {unpriced} recipe{unpriced === 1 ? ' uses' : 's use'} {retired ? 'items this Kitchen doesn’t stock or has no cost for' : 'ingredients without a price'}, so their cost is too low.
          {!retired && <button type="button" className="rounded-md font-medium text-primary underline" onClick={() => onShowIngredients('no_price')}>Price ingredients</button>}
        </p>
      )}
      {rebuild > 0 && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl border border-warning/40 bg-warning/5 p-3 text-sm">
          <AlertTriangle size={14} aria-hidden className="text-warning" /> {rebuild} recipe{rebuild === 1 ? ' still uses' : 's still use'} the old price list. New jobs can use {rebuild === 1 ? 'it' : 'them'} once {rebuild === 1 ? 'its' : 'their'} ingredients are chosen from the Kitchen’s stock{canEdit ? ': open one to rebuild it' : ''}.
        </p>
      )}
      {recipes.isError && <ErrorPanel message={recipes.error.message} onRetry={() => void recipes.refetch()} />}

      <DataTable
        label="Recipes"
        columns={columns}
        rows={recipes.data}
        loading={recipes.isPending}
        getRowId={(r) => r._id}
        onRowClick={(r) => setOpen(r._id)}
        defaultSort={{ id: 'name', dir: 'asc' }}
        resetPageKey={q}
        empty={
          q ? (
            <EmptyState size="compact" title="No recipes match" description={`Nothing is called "${q.trim()}". Check the spelling or clear the search.`} />
          ) : (
            <EmptyState
              size="compact"
              icon={<ChefHat />}
              title="No recipes yet"
              description={canEdit ? 'Add your first recipe with its ingredients so jobs can be costed.' : 'Recipes your kitchen lead adds show here.'}
              action={canEdit && <button type="button" className={btnPrimary} onClick={() => setOpen('new')}><Plus size={14} aria-hidden /> New recipe</button>}
            />
          )
        }
      />
      {canCosts && <p className="text-xs text-muted-foreground">Food cost per portion counts only the quantity used, not the whole pack bought{retired ? ', at the stock’s average cost' : ''}. Prices here are before packaging, overheads and running costs.</p>}

      {open && <RecipeDialog id={open === 'new' ? null : open} kitchenId={kitchenId} retired={retired} canEdit={canEdit} canCosts={canCosts} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** One recipe line in the editor: a Kitchen stock item by name, or an old price-list ingredient. */
type Line =
  | { kind: 'item'; item_name: string; item_category: string; unit: string; qty: number }
  | { kind: 'ingredient'; ingredient: string; name?: string; qty: number };

const itemKey = (category: string, name: string) => `${category.trim().toLowerCase()}|${name.trim().toLowerCase()}`;

function RecipeDialog({ id, kitchenId, retired, canEdit, canCosts, onClose }: { id: string | null; kitchenId?: string; retired: boolean; canEdit: boolean; canCosts: boolean; onClose: () => void }) {
  const recipe = useKitchenRecipe(id, kitchenId);
  if (id && (recipe.isPending || recipe.isError)) {
    return (
      <EntityDrawer title={recipe.isError ? 'Recipe unavailable' : 'Loading recipe…'} onClose={onClose}>
        {recipe.isError ? <ErrorPanel message={recipe.error.message} onRetry={() => void recipe.refetch()} /> : <PanelSkeleton label="Loading recipe…" />}
      </EntityDrawer>
    );
  }
  if (!canEdit && recipe.data) return <RecipeView recipe={recipe.data} canCosts={canCosts} onClose={onClose} />;
  return <RecipeEditor recipe={recipe.data ?? null} kitchenId={kitchenId} retired={retired} canCosts={canCosts} onClose={onClose} />;
}

const toLines = (recipe: KitchenRecipe | null): Line[] =>
  (recipe?.lines ?? []).map((l): Line =>
    l.item_name
      ? { kind: 'item', item_name: l.item_name, item_category: l.item_category ?? '', unit: l.unit ?? '', qty: l.qty }
      : {
          kind: 'ingredient',
          ingredient: typeof l.ingredient === 'string' ? l.ingredient : l.ingredient?._id ?? '',
          name: typeof l.ingredient === 'object' && l.ingredient ? l.ingredient.name : undefined,
          qty: l.qty,
        },
  );

function CostTotals({ batch, perPortion, unit }: { batch: number; perPortion: number | null; unit: string }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border text-sm">
      <div className="bg-background px-3 py-2"><dt className="text-xs text-muted-foreground">Batch cost</dt><dd className="font-semibold tabular-nums">{naira(batch)}</dd></div>
      <div className="bg-background px-3 py-2"><dt className="text-xs text-muted-foreground">Food cost per {unit.replace(/s$/, '') || 'portion'}</dt><dd className="font-semibold tabular-nums">{naira(perPortion)}</dd></div>
    </dl>
  );
}

/** Read-only recipe for people who can't edit pricing, costed from the chosen Kitchen's stock. */
function RecipeView({ recipe, canCosts, onClose }: { recipe: KitchenRecipe; canCosts: boolean; onClose: () => void }) {
  const lines = recipe.lines;
  const costed = recipe.costed_lines ?? [];
  const batch = costed.reduce((s, l) => s + (l.cost ?? 0), 0);
  return (
    <EntityDrawer title={recipe.name} subtitle={`${recipe.category ? `${recipe.category}, ` : ''}one batch yields ${recipe.yield_qty} ${recipe.yield_unit}`} onClose={onClose}>
      <div className="space-y-4">
        {recipe.needs_rebuild && (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge tone="warning">Needs rebuilding</StatusBadge>
            Some ingredients are still on the old price list, so new jobs can’t use this recipe yet.
          </p>
        )}
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Ingredients per batch</h3>
          <ul className="divide-y rounded-lg border text-sm">
            {costed.map((c, i) => {
              const l = lines[i];
              const used = l?.item_name ? `${formatStockQuantity(l.qty, l.unit)} ${l.unit}` : `${formatStockQuantity(c.stock_qty, c.stock_unit)} ${c.stock_unit}`;
              const inStock = l?.item_name && l.unit !== c.stock_unit && c.stocked ? `${formatStockQuantity(c.stock_qty, c.stock_unit)} ${c.stock_unit} of stock` : null;
              return (
                <li key={i} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span>
                    {l?.item_name ?? c.name}
                    {!c.stocked && <span className="block text-xs text-warning">{c.name.replace(/^.*\(/, '').replace(/\)$/, '') || 'Not stocked at this Kitchen'}</span>}
                  </span>
                  <span className="text-right tabular-nums">
                    {used}
                    {inStock && <span className="block text-xs text-muted-foreground">{inStock}</span>}
                    {canCosts && <span className="block text-xs text-muted-foreground">{c.cost == null ? 'No cost' : naira(c.cost)}</span>}
                  </span>
                </li>
              );
            })}
            {!costed.length && <li className="px-3 py-6 text-center text-muted-foreground">No ingredients on this recipe.</li>}
          </ul>
        </section>
        {canCosts && <CostTotals batch={batch} perPortion={recipe.yield_qty > 0 ? batch / recipe.yield_qty : null} unit={recipe.yield_unit} />}
        {recipe.notes && <p className="whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-sm">{recipe.notes}</p>}
      </div>
    </EntityDrawer>
  );
}

function RecipeEditor({ recipe, kitchenId, retired, canCosts, onClose }: { recipe: KitchenRecipe | null; kitchenId?: string; retired: boolean; canCosts: boolean; onClose: () => void }) {
  const ingredients = useKitchenIngredients({}, { enabled: true });
  const stock = useKitchenStockItems(kitchenId, { enabled: retired });
  const unitDefs = useUnitDefs();
  const ingById = useMemo(() => new Map((ingredients.data ?? []).map((i) => [String(i._id), i])), [ingredients.data]);
  const stockByKey = useMemo(() => new Map((stock.data ?? []).map((s) => [itemKey(s.category, s.name), s])), [stock.data]);
  const save = useSaveKitchenRecipe();
  const archive = useArchiveKitchenRecipe();
  const [form, setForm] = useState(() => ({
    name: recipe?.name ?? '',
    category: recipe?.category ?? '',
    yield_qty: recipe?.yield_qty ?? 0,
    yield_unit: recipe?.yield_unit ?? 'scoops',
    notes: recipe?.notes ?? '',
    lines: toLines(recipe),
  }));

  /** Stock quantity a line draws and what it costs, or why it can't be costed. */
  const costOf = (l: Line): { cost: number | null; note: string } => {
    if (l.kind === 'ingredient') {
      const i = ingById.get(l.ingredient);
      return i?.unit_cost != null ? { cost: i.unit_cost * l.qty, note: `${naira(i.unit_cost)} / ${i.unit} on the old price list` } : { cost: null, note: 'No price yet' };
    }
    const s = stockByKey.get(itemKey(l.item_category, l.item_name));
    if (!s) return { cost: null, note: 'Not stocked at this Kitchen' };
    try {
      const qty = toStockQuantity({ name: s.name, unit_of_measure: s.unit, size_qty: s.size_qty, size_unit: s.size_unit, carton_weight: s.carton_weight }, l.qty, l.unit, unitDefs);
      const drawn = l.unit === s.unit ? '' : `${formatStockQuantity(qty, s.unit)} ${s.unit} of stock, `;
      if (!s.avg_unit_cost) return { cost: null, note: `${drawn}no cost yet` };
      return { cost: s.avg_unit_cost * qty, note: `${drawn}${naira(s.avg_unit_cost)} / ${s.unit}` };
    } catch (e) {
      return { cost: null, note: e instanceof Error ? e.message : 'Can’t be measured in this unit' };
    }
  };
  const batch = form.lines.reduce((s, l) => s + (costOf(l).cost ?? 0), 0);
  const perPortion = form.yield_qty > 0 ? batch / form.yield_qty : null;
  const openJobs = recipe?.open_jobs ?? 0;
  const setLine = (i: number, line: Line) => setForm({ ...form, lines: form.lines.map((x, j) => (j === i ? line : x)) });
  const lineName = (l: Line) => (l.kind === 'item' ? l.item_name : ingById.get(l.ingredient)?.name ?? l.name ?? 'Unknown item');

  const pickItem = (i: number, key: string, qty: number) => {
    const s = stock.data?.find((x) => itemKey(x.category, x.name) === key);
    if (s) setLine(i, { kind: 'item', item_name: s.name, item_category: s.category, unit: s.unit, qty });
  };
  const addLine = () => {
    if (retired) {
      const first = stock.data?.[0];
      if (first) setForm({ ...form, lines: [...form.lines, { kind: 'item', item_name: first.name, item_category: first.category, unit: first.unit, qty: 1 }] });
    } else if (ingredients.data?.length) {
      setForm({ ...form, lines: [...form.lines, { kind: 'ingredient', ingredient: ingredients.data[0]._id, qty: 1 }] });
    }
  };

  const submit = () => {
    if (recipe && openJobs > 0 && !window.confirm(`This recipe is used in ${openJobs} open quote${openJobs === 1 ? '' : 's'} or job${openJobs === 1 ? '' : 's'}. They are re-costed with the new recipe the next time they are saved. Continue?`)) return;
    const lines: RecipeLineInput[] = form.lines
      .filter((l) => l.qty > 0)
      .map((l) => (l.kind === 'item' ? { item_name: l.item_name, item_category: l.item_category, unit: l.unit, qty: l.qty } : { ingredient: l.ingredient, qty: l.qty }))
      .filter((l) => l.item_name || l.ingredient);
    save.mutate(
      { id: recipe?._id, input: { ...form, lines } },
      { onSuccess: () => { toast.success(recipe ? 'Recipe saved' : 'Recipe added'); onClose(); }, onError: (e) => toast.error(e.message) },
    );
  };

  const canAdd = retired ? !!stock.data?.length : !!ingredients.data?.length;

  return (
    <FormSheet
      title={recipe ? `Edit ${recipe.name}` : 'New recipe'}
      description={openJobs > 0 ? `Used in ${openJobs} open quote${openJobs === 1 ? '' : 's'} or job${openJobs === 1 ? '' : 's'}` : 'Ingredients for one batch and how many portions it makes.'}
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Save recipe"
      submitting={save.isPending}
      disabledReason={!form.name.trim() ? 'Name the recipe' : !(form.yield_qty > 0) ? 'Set how much one batch yields' : null}
      preview={canCosts && form.lines.length > 0 ? <>Batch cost {naira(batch)}, {naira(perPortion)} per {form.yield_unit.replace(/s$/, '') || 'portion'}</> : undefined}
      width="lg"
    >
      <FormSection title="Recipe">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name" htmlFor="r-name"><input id="r-name" className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={120} /></Field>
          <Field label="Category" htmlFor="r-cat"><input id="r-cat" className={inputClass} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} maxLength={60} placeholder="Rice, protein, swallow…" /></Field>
          <Field label="One batch yields" htmlFor="r-yield"><NumberInput id="r-yield" value={form.yield_qty} onChange={(v) => setForm({ ...form, yield_qty: v })} /></Field>
          <Field label="Portion unit" htmlFor="r-unit"><input id="r-unit" className={inputClass} value={form.yield_unit} onChange={(e) => setForm({ ...form, yield_unit: e.target.value })} maxLength={40} placeholder="scoops, pieces, wraps" /></Field>
        </div>
      </FormSection>

      <FormSection
        title="Ingredients per batch"
        description={retired ? 'Pick from the Kitchen’s stock, in any unit that converts to how it is stocked. Only the quantity used counts.' : 'Only the quantity used counts, not the whole pack bought.'}
      >
        {retired && stock.data && !stock.data.length && (
          <EmptyState size="compact" title="No stock at this Kitchen yet" description="Add the Kitchen’s items in Inventory, then come back to build this recipe." />
        )}
        {!retired && ingredients.data && !ingredients.data.length && (
          <EmptyState size="compact" title="No ingredients yet" description="Add ingredients with their pack prices in the Ingredients tab, then come back to build this recipe." />
        )}
        {retired && form.lines.some((l) => l.kind === 'ingredient') && (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge tone="warning">Needs rebuilding</StatusBadge>
            New jobs can use this recipe once every ingredient is chosen from the Kitchen’s stock.
          </p>
        )}
        <div className="space-y-3">
          {form.lines.map((l, i) => {
            const { cost, note } = costOf(l);
            const name = lineName(l);
            if (l.kind === 'item') {
              const key = itemKey(l.item_category, l.item_name);
              const s = stockByKey.get(key);
              const unitChoices = s ? unitsFor({ name: s.name, unit_of_measure: s.unit, size_qty: s.size_qty, size_unit: s.size_unit, carton_weight: s.carton_weight }, unitDefs) : [l.unit];
              return (
                <div key={i} className="grid grid-cols-6 items-end gap-2">
                  <RowField index={i} noun="Ingredient" label="Item" htmlFor={`r-ing-${i}`} className="col-span-6 sm:col-span-3">
                    <FilterSelect
                      id={`r-ing-${i}`}
                      value={key}
                      onChange={(v) => pickItem(i, v, l.qty)}
                      options={[
                        ...(s ? [] : [{ value: key, label: `${l.item_name} (not stocked here)` }]),
                        ...(stock.data ?? []).map((o) => ({ value: itemKey(o.category, o.name), label: `${o.name} (${o.category})` })),
                      ]}
                    />
                  </RowField>
                  <RowField index={i} noun="Ingredient" label="Qty used" htmlFor={`r-qty-${i}`} className="col-span-2 sm:col-span-1">
                    <NumberInput id={`r-qty-${i}`} value={l.qty} step={0.1} onChange={(v) => setLine(i, { ...l, qty: v })} />
                  </RowField>
                  <RowField index={i} noun="Ingredient" label="Unit" htmlFor={`r-u-${i}`} className="col-span-3 sm:col-span-1">
                    <FilterSelect id={`r-u-${i}`} value={l.unit} onChange={(v) => setLine(i, { ...l, unit: v })} options={[...new Set([l.unit, ...unitChoices])].map((u) => ({ value: u, label: u }))} />
                  </RowField>
                  <Button type="button" variant="ghost" size="icon-lg" aria-label={`Remove ingredient ${i + 1}, ${name}`} onClick={() => setForm({ ...form, lines: form.lines.filter((_, j) => j !== i) })}><Trash2 aria-hidden /></Button>
                  {(canCosts || !s) && (
                    <p className={`col-span-6 -mt-1 text-xs tabular-nums ${cost == null ? 'text-warning' : 'text-muted-foreground'}`}>
                      {cost == null ? note : `${note}, ${naira(cost)} for this recipe`}
                    </p>
                  )}
                </div>
              );
            }
            const ing = ingById.get(l.ingredient);
            return (
              <div key={i} className="grid grid-cols-[1fr_8rem_auto] items-end gap-2">
                <RowField index={i} noun="Ingredient" label="Ingredient" htmlFor={`r-ing-${i}`}>
                  {retired ? (
                    <FilterSelect
                      id={`r-ing-${i}`}
                      value="none"
                      onChange={(v) => {
                        const s = stock.data?.find((x) => itemKey(x.category, x.name) === v);
                        if (s) setLine(i, { kind: 'item', item_name: s.name, item_category: s.category, unit: s.unit, qty: l.qty });
                      }}
                      options={[
                        { value: 'none', label: `Choose the stock item for ${name}` },
                        ...(stock.data ?? []).map((o) => ({ value: itemKey(o.category, o.name), label: `${o.name} (${o.category})` })),
                      ]}
                    />
                  ) : (
                    <select id={`r-ing-${i}`} className={inputClass} value={l.ingredient} onChange={(e) => setLine(i, { ...l, ingredient: e.target.value })}>
                      {(ingredients.data ?? []).map((o) => <option key={o._id} value={o._id}>{o.name} ({o.unit})</option>)}
                    </select>
                  )}
                </RowField>
                <RowField index={i} noun="Ingredient" label="Qty used" htmlFor={`r-qty-${i}`}>
                  <NumberInput id={`r-qty-${i}`} value={l.qty} step={0.1} onChange={(v) => setLine(i, { ...l, qty: v })} suffix={ing?.unit} />
                </RowField>
                <Button type="button" variant="ghost" size="icon-lg" aria-label={`Remove ingredient ${i + 1}, ${name}`} onClick={() => setForm({ ...form, lines: form.lines.filter((_, j) => j !== i) })}><Trash2 aria-hidden /></Button>
                {retired ? (
                  <p className="col-span-3 -mt-1 text-xs text-warning">
                    {name} is on the old price list. Choose the Kitchen stock item it uses{canCosts && cost != null ? `; until then it costs ${naira(cost)}` : ''}.
                  </p>
                ) : canCosts && (
                  <p className={`col-span-3 -mt-1 text-xs tabular-nums ${cost == null ? 'text-warning' : 'text-muted-foreground'}`}>
                    {cost == null ? note : `${note}, ${naira(cost)} for this recipe`}
                  </p>
                )}
              </div>
            );
          })}
        </div>
        <button type="button" className={btnSecondary} disabled={!canAdd} onClick={addLine}>
          <Plus size={14} aria-hidden /> Add ingredient
        </button>
        {canCosts && form.lines.length > 0 && <CostTotals batch={batch} perPortion={perPortion} unit={form.yield_unit} />}
      </FormSection>

      <FormSection title="Notes" optional defaultOpen={!!form.notes}>
        <Field label="Method or notes" htmlFor="r-notes"><textarea id="r-notes" className={`${inputClass} h-20 py-2`} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={2000} /></Field>
      </FormSection>

      {recipe && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 p-4">
          <p className="text-sm text-muted-foreground">Archived recipes keep their costing on existing jobs but can&apos;t be added to new menus.</p>
          <button
            type="button"
            className={btnDanger}
            disabled={archive.isPending}
            onClick={() => {
              if (!window.confirm(`Archive ${recipe.name}? Existing jobs keep their costing; it can no longer be added to new menus.`)) return;
              archive.mutate(recipe._id, { onSuccess: () => { toast.success('Recipe archived'); onClose(); }, onError: (e) => toast.error(e.message) });
            }}
          >
            <Archive size={14} aria-hidden /> Archive recipe
          </button>
        </section>
      )}
    </FormSheet>
  );
}
