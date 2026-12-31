export type BatchStockDraft = { quantity: number; cost?: number };

/**
 * What the batch update form sends for each product, and what its review step lists.
 * Only a Purchase carries a cost: with any other type the API can put it over the product's average cost.
 */
export function batchStockUpdates(type: string, drafts: Record<string, BatchStockDraft>) {
  return Object.entries(drafts)
    .filter(([, draft]) => draft.quantity !== 0)
    .map(([itemId, draft]) => ({
      item_id: itemId,
      quantity: draft.quantity,
      unit_cost: type === 'PURCHASE' && draft.cost != null ? Math.round(draft.cost * 100) / 100 : undefined,
    }));
}
