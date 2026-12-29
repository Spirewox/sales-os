'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Plus, Ruler, Tags } from 'lucide-react';
import { usePermissions } from '@/hooks/use-permissions';
import {
  useCreateInventoryCategory, useCreateKitchenCategory, useCreateUnit, useInventoryCategories, useKitchenCategories,
  useSetInventoryCategoryActive, useSetUnitActive, useUnits, useUpdateKitchenCategory,
  type InventoryCategoryRow, type KitchenCategoryRow, type UnitRow,
} from '@/hooks/use-units';
import type { UnitKind } from '@/lib/unit-conversion';
import { FilterSelect } from '@/components/filter-select';
import { DataTable, EmptyState, FormField, FormSection, FormSheet, StatusBadge, type Column } from '@/components/app';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RowMenu, SectionHeading } from './settings-ui';

const KIND_LABEL: Record<UnitKind, string> = { weight: 'Weight', volume: 'Volume', count: 'Count' };
const BASE: Record<Exclude<UnitKind, 'count'>, string> = { weight: 'Kg', volume: 'Liters' };

/** The shared unit list, and the inventory and kitchen category lists. Everyone reads them; admins (manage locations) change them. */
export function UnitsSection() {
  const { can } = usePermissions();
  const canManage = can('settings.manage_hubs');
  const units = useUnits({ includeInactive: true });
  const categories = useKitchenCategories({ includeInactive: true });
  const inventoryCategories = useInventoryCategories({ includeInactive: true });
  const setUnitActive = useSetUnitActive();
  const setInventoryCategoryActive = useSetInventoryCategoryActive();
  const updateCategory = useUpdateKitchenCategory();
  const [addingUnit, setAddingUnit] = useState(false);
  const [addingInventoryCategory, setAddingInventoryCategory] = useState(false);
  const [category, setCategory] = useState<KitchenCategoryRow | 'new' | null>(null);

  const toggleUnit = (u: UnitRow) =>
    setUnitActive.mutate(
      { id: u._id, is_active: !u.is_active },
      { onSuccess: () => toast.success(`${u.name} ${u.is_active ? 'turned off' : 'restored'}`), onError: (e) => toast.error(e.message) },
    );
  const toggleCategory = (c: KitchenCategoryRow) =>
    updateCategory.mutate(
      { id: c._id, is_active: !c.is_active },
      { onSuccess: () => toast.success(`${c.name} ${c.is_active ? 'turned off' : 'restored'}`), onError: (e) => toast.error(e.message) },
    );

  const toggleInventoryCategory = (c: InventoryCategoryRow) =>
    setInventoryCategoryActive.mutate(
      { id: c._id, is_active: !c.is_active },
      { onSuccess: () => toast.success(`${c.name} ${c.is_active ? 'turned off' : 'restored'}`), onError: (e) => toast.error(e.message) },
    );

  const unitColumns: Column<UnitRow>[] = [
    { id: 'name', header: 'Unit', mobile: 'title', cell: (u) => u.name },
    { id: 'kind', header: 'Measures', mobile: 'subtitle', cell: (u) => KIND_LABEL[u.kind] },
    {
      id: 'size', header: 'Size', align: 'right', mobile: 'value',
      cell: (u) => (u.kind === 'count' ? 'Set per item' : `${u.factor} ${BASE[u.kind]}`),
    },
    {
      id: 'status', header: 'Status', mobile: 'meta',
      cell: (u) => (u.system ? <StatusBadge tone="neutral">Built in</StatusBadge> : u.is_active ? <StatusBadge tone="good">Active</StatusBadge> : <StatusBadge tone="neutral">Off</StatusBadge>),
    },
    ...(canManage
      ? ([{
          id: 'actions', header: '', align: 'right',
          cell: (u) => <RowMenu label={`Actions for ${u.name}`} items={[{ label: u.is_active ? 'Turn off' : 'Restore', onSelect: () => toggleUnit(u), hidden: u.system }]} />,
        }] satisfies Column<UnitRow>[])
      : []),
  ];

  const inventoryCategoryColumns: Column<InventoryCategoryRow>[] = [
    { id: 'name', header: 'Inventory category', mobile: 'title', cell: (c) => c.name },
    { id: 'status', header: 'Status', mobile: 'meta', cell: (c) => (c.is_active ? <StatusBadge tone="good">Active</StatusBadge> : <StatusBadge tone="neutral">Off</StatusBadge>) },
  ];

  const categoryColumns: Column<KitchenCategoryRow>[] = [
    { id: 'name', header: 'Kitchen category', mobile: 'title', cell: (c) => c.name },
    { id: 'status', header: 'Status', mobile: 'meta', cell: (c) => (c.is_active ? <StatusBadge tone="good">Active</StatusBadge> : <StatusBadge tone="neutral">Off</StatusBadge>) },
    ...(canManage
      ? ([{
          id: 'actions', header: '', align: 'right',
          cell: (c) => (
            <RowMenu
              label={`Actions for ${c.name}`}
              items={[
                { label: 'Rename', onSelect: () => setCategory(c) },
                { label: c.is_active ? 'Turn off' : 'Restore', onSelect: () => toggleCategory(c) },
              ]}
            />
          ),
        }] satisfies Column<KitchenCategoryRow>[])
      : []),
  ];

  return (
    <section aria-labelledby="settings-units" className="space-y-8">
      <div className="space-y-4">
        <SectionHeading
          id="settings-units"
          title="Units"
          description="One list for stock and the Kitchen. Weight and volume convert by themselves; a pack or piece gets its size on each item."
          action={canManage && <Button type="button" size="control" onClick={() => setAddingUnit(true)}><Plus aria-hidden /> Add unit</Button>}
        />
        <DataTable
          label="Units"
          columns={unitColumns}
          rows={units.data}
          loading={units.isPending}
          getRowId={(u) => u._id}
          empty={<EmptyState size="compact" icon={<Ruler />} title="No units yet" description="The built-in units appear once the server has started." />}
        />
      </div>

      <div className="space-y-4">
        <SectionHeading
          title="Inventory categories"
          description="For the products your Outlets sell. New ones show at once in product, sales and supplier forms and filters."
          action={canManage && <Button type="button" size="control" variant="outline" onClick={() => setAddingInventoryCategory(true)}><Plus aria-hidden /> Add inventory category</Button>}
        />
        <DataTable
          label="Inventory categories"
          columns={inventoryCategoryColumns}
          rows={inventoryCategories.data}
          loading={inventoryCategories.isPending}
          getRowId={(c) => c._id}
          rowActions={canManage ? (c) => (
            <RowMenu label={`Actions for ${c.name}`} items={[{ label: c.is_active ? 'Turn off' : 'Restore', onSelect: () => toggleInventoryCategory(c) }]} />
          ) : undefined}
          empty={<EmptyState size="compact" icon={<Tags />} title="No inventory categories yet" description="The starting categories appear once the server has started." />}
        />
      </div>

      <div className="space-y-4">
        <SectionHeading
          title="Kitchen categories"
          description="For Kitchen-only items such as spices, oil and packaging. They never show in sales filters."
          action={canManage && <Button type="button" size="control" variant="outline" onClick={() => setCategory('new')}><Plus aria-hidden /> Add category</Button>}
        />
        <DataTable
          label="Kitchen categories"
          columns={categoryColumns}
          rows={categories.data}
          loading={categories.isPending}
          getRowId={(c) => c._id}
          empty={<EmptyState size="compact" icon={<Tags />} title="No kitchen categories yet" description="The starting categories appear once the server has started." />}
        />
      </div>

      {addingUnit && <UnitSheet onClose={() => setAddingUnit(false)} />}
      {addingInventoryCategory && <InventoryCategorySheet onClose={() => setAddingInventoryCategory(false)} />}
      {category && <CategorySheet category={category === 'new' ? null : category} onClose={() => setCategory(null)} />}
    </section>
  );
}

function UnitSheet({ onClose }: Readonly<{ onClose: () => void }>) {
  const create = useCreateUnit();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<UnitKind>('count');
  const [factor, setFactor] = useState('');
  const size = Number(factor);
  const disabledReason = !name.trim() ? 'Name the unit' : kind !== 'count' && !(size > 0) ? `Give its size in ${BASE[kind]}` : null;
  return (
    <FormSheet
      title="Add unit"
      description="Use it for stock and recipes straight away."
      onClose={onClose}
      submitLabel="Add unit"
      submitting={create.isPending}
      disabledReason={disabledReason}
      onSubmit={() =>
        create.mutate(
          { name: name.trim(), kind, factor: kind === 'count' ? null : size },
          { onSuccess: () => { toast.success(`${name.trim()} added`); onClose(); }, onError: (e) => toast.error(e.message) },
        )
      }
    >
      <FormSection title="Unit">
        <FormField label="Name" htmlFor="unit-name" required hint="As people write it, such as tin, cup or crate.">
          <Input id="unit-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} />
        </FormField>
        <FormField label="Measures" htmlFor="unit-kind">
          <FilterSelect
            id="unit-kind"
            value={kind}
            onChange={(v) => setKind(v as UnitKind)}
            options={[{ value: 'count', label: 'Count (each item sets its own size)' }, { value: 'weight', label: 'Weight' }, { value: 'volume', label: 'Volume' }]}
          />
        </FormField>
        {kind !== 'count' && (
          <FormField label={`One ${name.trim() || 'unit'} in ${BASE[kind]}`} htmlFor="unit-factor" required hint={kind === 'weight' ? 'A gram is 0.001 Kg.' : 'A cup is 0.25 Liters.'}>
            <Input id="unit-factor" type="number" inputMode="decimal" min={0} step="any" value={factor} onChange={(e) => setFactor(e.target.value)} />
          </FormField>
        )}
      </FormSection>
    </FormSheet>
  );
}

function InventoryCategorySheet({ onClose }: Readonly<{ onClose: () => void }>) {
  const create = useCreateInventoryCategory();
  const [name, setName] = useState('');
  return (
    <FormSheet
      title="Add inventory category"
      description="For products your Outlets sell. Use it straight away."
      onClose={onClose}
      submitLabel="Add category"
      submitting={create.isPending}
      disabledReason={!name.trim() ? 'Name the category' : null}
      onSubmit={() =>
        create.mutate(
          { name: name.trim() },
          { onSuccess: () => { toast.success(`${name.trim()} added`); onClose(); }, onError: (e) => toast.error(e.message) },
        )
      }
    >
      <FormSection title="Category">
        <FormField label="Name" htmlFor="icat-name" required hint="As people know it, such as Dairy or Vegetables.">
          <Input id="icat-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </FormField>
      </FormSection>
    </FormSheet>
  );
}

function CategorySheet({ category, onClose }: Readonly<{ category: KitchenCategoryRow | null; onClose: () => void }>) {
  const create = useCreateKitchenCategory();
  const update = useUpdateKitchenCategory();
  const [name, setName] = useState(category?.name ?? '');
  const done = (msg: string) => ({ onSuccess: () => { toast.success(msg); onClose(); }, onError: (e: Error) => toast.error(e.message) });
  return (
    <FormSheet
      title={category ? `Rename ${category.name}` : 'Add kitchen category'}
      description={category ? 'Items and recipes in this category move with the new name.' : 'For Kitchen-only items.'}
      onClose={onClose}
      submitLabel={category ? 'Save name' : 'Add category'}
      submitting={create.isPending || update.isPending}
      disabledReason={!name.trim() ? 'Name the category' : null}
      onSubmit={() =>
        category
          ? update.mutate({ id: category._id, name: name.trim() }, done('Category renamed'))
          : create.mutate({ name: name.trim() }, done(`${name.trim()} added`))
      }
    >
      <FormSection title="Category">
        <FormField label="Name" htmlFor="kcat-name" required>
          <Input id="kcat-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </FormField>
      </FormSection>
    </FormSheet>
  );
}
