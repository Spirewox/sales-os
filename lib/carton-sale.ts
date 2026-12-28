import type { SaleFormUnit } from './volume-units';

type CartonItem = { unitOfMeasure?: string; baseSellingPrice?: number; cartonPrice?: number | null; cartonWeight?: number | null };

/**
 * Sold by Carton or Kg: products stocked in cartons, and those stocked in Kg with a carton price (the till's
 * rule too). The API takes a Carton sale of Kg stock by its weighed kg, so only carton stock needs a carton weight.
 */
export const soldByCarton = (item?: CartonItem): boolean =>
  item?.unitOfMeasure === 'Cartons' || (item?.unitOfMeasure === 'Kg' && Number(item.cartonPrice) > 0);

export const defaultCartonUnit = (item: CartonItem): SaleFormUnit => (item.unitOfMeasure === 'Cartons' ? 'Carton' : 'Kg');

/** The kg a carton quantity should weigh, or 0 when the product has no carton weight. */
export function suggestedCartonKg(qty: number, item?: CartonItem): number {
  const weight = Number(item?.cartonWeight) || 0;
  return qty > 0 && weight > 0 ? Math.round(qty * weight * 100) / 100 : 0;
}

/** What still blocks a sale by Carton or Kg, by form field. */
export function cartonSaleErrors(item: CartonItem, unit: SaleFormUnit, quantity: number, weighedKg: number): Partial<Record<'saleUnit' | 'quantity' | 'saleWeightKg', string>> {
  if (item.unitOfMeasure === 'Cartons' && !(Number(item.cartonWeight) > 0)) return { saleUnit: 'Set the SKU carton weight before recording a sale.' };
  if (!unit) return { saleUnit: 'Select Carton or Kg.' };
  if (unit === 'Kg') return Number(item.baseSellingPrice) > 0 ? {} : { saleUnit: 'Set a selling price on the SKU before selling by Kg.' };
  const doubled = quantity * 2;
  return {
    ...(Number(item.cartonPrice) > 0 ? {} : { saleUnit: 'Set a carton selling price on the SKU before selling by Carton.' }),
    ...(quantity > 0 && Math.abs(doubled - Math.round(doubled)) <= 1e-6 ? {} : { quantity: 'Carton quantity must be a multiple of 0.5.' }),
    ...(weighedKg > 0 ? {} : { saleWeightKg: 'Enter the weighed kg for Carton sales.' }),
  };
}
