// Same file as fud-farmer-crm-be src/units/unit-conversion.ts: keep them identical.
/**
 * The one place that answers "how many stock units is X of unit Y for this item?"
 * (KITCHEN_INVENTORY_PLAN.md, Units). Recipes, deduction and inventory request lines all use it.
 *
 * Pure: the admin-managed unit list is passed in. Weight and volume units carry a factor to their
 * base (Kg, Liters). A count unit (pack, pc, Cartons...) can be measured in weight or volume only
 * when the item records its own size (1 pack = 5 Kg). A Carton's carton weight is that size, in Kg.
 */

export type UnitKind = 'weight' | 'volume' | 'count';

export interface UnitDef {
  name: string;
  kind: UnitKind;
  /** Weight: Kg per unit. Volume: Liters per unit. Count: null. */
  factor: number | null;
}

/**
 * Seeded list. Names are the strings products already store ("Cartons", "Liters"), so existing
 * products keep working exactly as before.
 */
export const DEFAULT_UNITS: UnitDef[] = [
  { name: 'Kg', kind: 'weight', factor: 1 },
  { name: 'g', kind: 'weight', factor: 0.001 },
  { name: 'Liters', kind: 'volume', factor: 1 },
  { name: 'ml', kind: 'volume', factor: 0.001 },
  { name: 'Units', kind: 'count', factor: null },
  { name: 'pack', kind: 'count', factor: null },
  { name: 'pc', kind: 'count', factor: null },
  { name: 'Cartons', kind: 'count', factor: null },
];

/** Other spellings in use (the kitchen's old list, request lines, imports) for the seeded units. */
const ALIASES: Record<string, string> = {
  kg: 'Kg', kgs: 'Kg', kilogram: 'Kg', kilograms: 'Kg',
  g: 'g', gram: 'g', grams: 'g',
  l: 'Liters', liter: 'Liters', liters: 'Liters', litre: 'Liters', litres: 'Liters',
  ml: 'ml', milliliter: 'ml', milliliters: 'ml', millilitre: 'ml', millilitres: 'ml',
  unit: 'Units', units: 'Units',
  pack: 'pack', packs: 'pack',
  pc: 'pc', pcs: 'pc', piece: 'pc', pieces: 'pc',
  carton: 'Cartons', cartons: 'Cartons',
};

export class UnitConversionError extends Error {}

const key = (s: string) => s.trim().toLowerCase();

/** The list entry for a unit name or one of its spellings, or null. */
export function findUnit(name: string | null | undefined, units: UnitDef[]): UnitDef | null {
  if (!name || !name.trim()) return null;
  const k = key(name);
  const direct = units.find((u) => key(u.name) === k);
  if (direct) return direct;
  const alias = ALIASES[k];
  return alias ? units.find((u) => key(u.name) === key(alias)) ?? null : null;
}

export interface ConvertibleItem {
  name: string;
  unit_of_measure?: string | null;
  carton_weight?: number | null;
  /** For an item stocked in a count unit: how much one stock unit holds. */
  size_qty?: number | null;
  size_unit?: string | null;
}

/** An item's size per stock unit as { amount in base units, kind }, or null. */
function sizeOf(item: ConvertibleItem, stock: UnitDef, units: UnitDef[]): { base: number; kind: UnitKind } | null {
  if (stock.kind !== 'count') return null;
  const sizeUnit = findUnit(item.size_unit, units);
  const sizeQty = Number(item.size_qty);
  if (sizeUnit && sizeUnit.kind !== 'count' && sizeQty > 0) return { base: sizeQty * Number(sizeUnit.factor), kind: sizeUnit.kind };
  const carton = Number(item.carton_weight);
  if (key(stock.name) === 'cartons' && carton > 0) return { base: carton, kind: 'weight' };
  return null;
}

function round(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

export function toStockQuantity(item: ConvertibleItem, qty: number, unit: string, units: UnitDef[]): number {
  const stockName = item.unit_of_measure || 'Units';
  const stock = findUnit(stockName, units);
  if (!stock) throw new UnitConversionError(`Unknown unit "${stockName}"`);
  const entered = findUnit(unit, units);
  if (!entered) throw new UnitConversionError(`Unknown unit "${unit}"`);
  const n = Number(qty);
  if (entered === stock) return n;

  if (entered.kind !== 'count' && stock.kind === entered.kind) {
    return round((n * Number(entered.factor)) / Number(stock.factor));
  }
  if (entered.kind !== 'count' && stock.kind === 'count') {
    const size = sizeOf(item, stock, units);
    if (!size) throw new UnitConversionError(`"${item.name}" is stocked in ${stock.name} with no size, so it cannot be measured in ${entered.name}`);
    if (size.kind !== entered.kind) throw new UnitConversionError(`"${item.name}" is stocked in ${stock.name} and cannot be measured in ${entered.name}`);
    return round((n * Number(entered.factor)) / size.base);
  }
  throw new UnitConversionError(`"${item.name}" is stocked in ${stock.name} and cannot be measured in ${entered.name}`);
}

/** The units an item can be measured in: its stock unit first, then every unit it converts from. */
export function unitsFor(item: ConvertibleItem, units: UnitDef[]): string[] {
  const stock = findUnit(item.unit_of_measure || 'Units', units);
  if (!stock) return [item.unit_of_measure || 'Units'];
  const out = [stock.name];
  for (const u of units) {
    if (u === stock || u.kind === 'count') continue;
    try {
      toStockQuantity(item, 1, u.name, units);
      out.push(u.name);
    } catch {
      // not measurable in this unit
    }
  }
  return out;
}
