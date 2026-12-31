export type BatchStockDraft = { quantity: number; cost?: number };

/** A sale or transfer takes stock out, whether or not a minus is typed. Other types go as typed. */
function movementQuantity(type: string, quantity: number) {
  return quantity !== 0 && (type === 'SALE' || type === 'TRANSFER') ? -Math.abs(quantity) : quantity;
}

/** Why a quantity can't be sent for this movement type, or null when it can. */
export function batchQuantityProblem(type: string, quantity: number, onHand: number): string | null {
  const change = movementQuantity(type, quantity);
  if (change >= 0) return null;
  if (type === 'PURCHASE' || type === 'RETURN') {
    return `A ${type.toLowerCase()} can't be a minus. Use Adjustment to take stock out.`;
  }
  return -change > onHand ? 'More than is on hand' : null;
}

/**
 * What the batch update form sends for each product, and what its review step lists.
 * Only a Purchase carries a cost: with any other type the API can put it over the product's average cost.
 */
export function batchStockUpdates(type: string, drafts: Record<string, BatchStockDraft>) {
  return Object.entries(drafts)
    .filter(([, draft]) => draft.quantity !== 0)
    .map(([itemId, draft]) => ({
      item_id: itemId,
      quantity: movementQuantity(type, draft.quantity),
      unit_cost: type === 'PURCHASE' && draft.cost != null ? Math.round(draft.cost * 100) / 100 : undefined,
    }));
}
