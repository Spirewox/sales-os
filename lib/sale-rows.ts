import type { Sale } from '@/types';
import type { ApiSale } from '@/types/api';

function mapSaleItem(item: NonNullable<ApiSale['item']>): NonNullable<Sale['item']> {
  return {
    productId: item.product_id || item.product,
    productName: item.product_name,
    quantity: item.quantity,
    unit: item.unit,
    saleUnit: item.sale_unit,
    stockQuantity: item.stock_quantity,
    saleWeightKg: item.sale_weight_kg,
    category: item.category,
    batchNumber: item.batch_number,
    batchAllocations: item.batch_allocations?.map((allocation) => ({ batchNumber: allocation.batch_number, quantity: allocation.quantity, unitCost: allocation.unit_cost })),
    unitCost: item.unit_cost,
    unitPrice: item.unit_price,
  };
}

const itemDetails = (item?: ApiSale['item']) =>
  item?.quantity && item.product_name ? `${item.quantity}${item.unit ? ` ${item.unit}` : ''} of ${item.product_name}` : item?.product_name;

/** A sale's product, and each of them when it has several. */
export function mapSaleItems(s: Pick<ApiSale, 'item' | 'items' | 'lines' | 'product_details'>): Pick<Sale, 'item' | 'lines' | 'productDetails'> {
  // The API joins a product's stock batches in `lines`; `item` alone would be only the first batch.
  const item = s.lines?.[0] ?? s.item ?? s.items?.[0];
  return {
    item: item ? mapSaleItem(item) : undefined,
    lines: s.lines && s.lines.length > 1
      ? s.lines.map((l) => ({
          item: mapSaleItem(l),
          amount: l.amount,
          discount: l.discount ?? 0,
          amountPaid: l.amount_paid ?? 0,
          profitAmount: l.profit_amount ?? 0,
          profitMargin: l.profit_margin ?? 0,
          matches: l.matches !== false,
        }))
      : undefined,
    productDetails: s.product_details ?? (s.lines?.length ? s.lines.map(itemDetails).filter(Boolean).join(', ') : itemDetails(item)),
  };
}

/** One row of the Sales list: a sale, or one product of a sale that has several. `id` stays the sale's. */
export type SaleRow = Sale & { rowId: string; part?: { number: number; of: number } };

/**
 * The rows a sale takes in the list and in exports: one per product, each with its own item, amount,
 * payment and profit. Products a filter leaves out get no row.
 */
export function saleRows(sale: Sale): SaleRow[] {
  const { lines } = sale;
  if (!lines) return [{ ...sale, rowId: sale.id }];
  return lines.flatMap(({ matches, ...line }, i) =>
    matches ? [{ ...sale, ...line, lines: undefined, productDetails: line.item.productName, rowId: `${sale.id}:${i}`, part: { number: i + 1, of: lines.length } }] : []);
}
