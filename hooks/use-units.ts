'use client';

import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosGet, axiosPatch, axiosPost } from '@/lib/api';
import { PRODUCT_CATEGORIES } from '@/lib/product-categories';
import { DEFAULT_UNITS, type UnitDef, type UnitKind } from '@/lib/unit-conversion';

/** A unit on the shared list (Settings → Units). Seeded units are `system` and can't be changed. */
export interface UnitRow extends UnitDef {
  _id: string;
  is_active: boolean;
  system: boolean;
}

/** A category for Kitchen-only items, kept apart from the Outlet category list. */
export interface KitchenCategoryRow {
  _id: string;
  name: string;
  is_active: boolean;
}

/** A category for products our Outlets sell (Settings → Units and categories). */
export type InventoryCategoryRow = KitchenCategoryRow;

export const unitKeys = {
  units: (all: boolean) => ['units', all] as const,
  inventoryCategories: (all: boolean) => ['inventory-categories', all] as const,
  kitchenCategories: (all: boolean) => ['kitchen-categories', all] as const,
};

export function useUnits(opts: { includeInactive?: boolean } = {}) {
  const all = !!opts.includeInactive;
  return useQuery({
    queryKey: unitKeys.units(all),
    queryFn: async () => ((await axiosGet(`units${all ? '?include_inactive=true' : ''}`, true)) as { data: UnitRow[] }).data,
    staleTime: 60_000,
  });
}

/** Active units for conversions and pickers; the seed list until the API answers. */
export function useUnitDefs(): UnitDef[] {
  const { data } = useUnits();
  return data ? data.filter((u) => u.is_active).map(({ name, kind, factor }) => ({ name, kind, factor })) : DEFAULT_UNITS;
}

export function useInventoryCategories(opts: { includeInactive?: boolean } = {}) {
  const all = !!opts.includeInactive;
  return useQuery({
    queryKey: unitKeys.inventoryCategories(all),
    queryFn: async () => ((await axiosGet(`inventory-categories${all ? '?include_inactive=true' : ''}`, true)) as { data: InventoryCategoryRow[] }).data,
    staleTime: 60_000,
  });
}

/**
 * Category names for a picker (active only) or, with `includeInactive`, for a filter: past sales and products
 * keep a category after it is turned off. The starting list stands in until the API answers.
 */
export function useInventoryCategoryNames(opts: { includeInactive?: boolean } = {}): string[] {
  const { data } = useInventoryCategories(opts);
  return useMemo(() => (data?.length ? data.map((c) => c.name) : PRODUCT_CATEGORIES), [data]);
}

export function useKitchenCategories(opts: { includeInactive?: boolean } = {}) {
  const all = !!opts.includeInactive;
  return useQuery({
    queryKey: unitKeys.kitchenCategories(all),
    queryFn: async () => ((await axiosGet(`kitchen-categories${all ? '?include_inactive=true' : ''}`, true)) as { data: KitchenCategoryRow[] }).data,
    staleTime: 60_000,
  });
}

function useListMutation<T>(fn: (input: T) => Promise<unknown>, key: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => void qc.invalidateQueries({ queryKey: [key] }) });
}

export const useCreateUnit = () =>
  useListMutation((input: { name: string; kind: UnitKind; factor?: number | null }) => axiosPost('units', input, true), 'units');
export const useSetUnitActive = () =>
  useListMutation(({ id, is_active }: { id: string; is_active: boolean }) => axiosPatch(`units/${id}`, { is_active }, true), 'units');
export const useCreateInventoryCategory = () =>
  useListMutation((input: { name: string }) => axiosPost('inventory-categories', input, true), 'inventory-categories');
export const useSetInventoryCategoryActive = () =>
  useListMutation(({ id, is_active }: { id: string; is_active: boolean }) => axiosPatch(`inventory-categories/${id}`, { is_active }, true), 'inventory-categories');
export const useCreateKitchenCategory = () =>
  useListMutation((input: { name: string }) => axiosPost('kitchen-categories', input, true), 'kitchen-categories');
export const useUpdateKitchenCategory = () =>
  useListMutation(({ id, ...input }: { id: string; name?: string; is_active?: boolean }) => axiosPatch(`kitchen-categories/${id}`, input, true), 'kitchen-categories');
