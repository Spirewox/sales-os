/**
 * FudFarmer Customer App — domain types.
 *
 * IMPORTANT: these types are deliberately NARROWER than the CRM's own.
 * The CRM's `Customer`, `InventoryItem` and `CreditRecord` carry internal
 * fields that must never reach a customer's phone:
 *
 *   InventoryItem  → avgUnitCost, lastPurchasePrice, priceHistory, supplier,
 *                    ownerCustomerId, revenueSharePct   (margins & consignment)
 *   CreditRecord   → creditLimit, flagged, flagReason    (internal risk notes)
 *   Customer       → segments                            (inferred religion,
 *                                                         employment, household)
 *
 * The server projects down to the shapes below. Anything added here must be
 * safe to show to the person it belongs to — and to no one else.
 */

export type Tier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum';

/** What the customer sees about themselves. */
export interface CustomerProfile {
  id: string;
  name: string;
  phone: string;
  /** 'B2B' | 'B2C' — drives copy, not access. */
  type: string;
  companyName?: string;
  location?: string;
  joinedDate: string;
  totalOrders: number;
  totalSpent: number;
  tier: Tier;
}

/* ─────────── Orders ───────────
 * Projected from the CRM's `Sale`. Everything commercial is stripped:
 *   Sale.profitMargin, Sale.profitAmount   → our margin on them
 *   Sale.agentId / agentName               → internal staffing
 *   Sale.notes                             → staff commentary about them
 *   SaleItem.unitCost, SaleItem.profit     → what we paid
 * What remains is what a receipt would show.
 */

/** Customer-facing wording. The CRM's internal 'Approved' means nothing to a
 *  buyer, and 'Requested' has no CRM equivalent — it exists only between a
 *  WhatsApp handoff and staff logging the sale (Phase 3). */
export type OrderState =
  | 'Requested'   // sent to WhatsApp, not yet logged — NOT a confirmed order
  | 'Confirmed'
  | 'Paid'
  | 'On credit'
  | 'Cancelled';

export interface OrderLine {
  name: string;
  sku?: string;
  quantity: number;
  uom: string;
  unitPrice: number;
  lineTotal: number;
}

export interface CustomerOrder {
  id: string;
  /** Short human reference the customer can quote on WhatsApp. */
  reference: string;
  date: string;
  amount: number;
  amountPaid?: number;
  state: OrderState;
  /** Absent when the order was collected rather than delivered. */
  deliveryStatus?: string;
  channel?: string;
  lines: OrderLine[];
}

/* ─────────── Claiming an account ───────────
 * Phone + OTP is the whole security model: the OTP proves the person holds
 * the number, and the number identifies the customer. Nothing else may link
 * a claimant to a profile without a human confirming it (see 'review').
 */

export type ClaimOutcome =
  /** Number matched a CRM customer and the OTP checked out. */
  | 'linked'
  /** OTP was correct but no profile matched — staff will match manually. */
  | 'review'
  /** Wrong or expired code. */
  | 'bad_code'
  /** Too many attempts on this number. */
  | 'locked';

export interface ClaimResult {
  outcome: ClaimOutcome;
  session?: Session;
  /** Shown to the customer on 'review' — never a list of candidate profiles. */
  message?: string;
}

export interface Session {
  customerId: string;
  phone: string;
  claimedAt: string;
  /** Stands in for the server-issued token. See lib/auth.ts. */
  token: string;
}

/** A request for a profile match, raised when a number isn't on file.
 *  Resolved by staff in the CRM — never auto-linked. */
export interface MatchRequest {
  id: string;
  phone: string;
  /** What the customer told us about themselves, to help staff find them. */
  statedName: string;
  statedBusiness?: string;
  /** The store they usually buy from — the single most useful filter for
   *  staff, since it narrows candidates to one location's customer base. */
  storeId?: string;
  createdAt: string;
  status: 'pending' | 'linked' | 'rejected';
}

/* ─────────── Credit ───────────
 * Projected from the CRM's `CreditRecord`. What is deliberately NOT here:
 *   creditLimit   → how much rope we give them, an internal risk decision
 *   flagged       → our own suspicion flag
 *   flagReason    → the words staff wrote about them
 * Showing any of it would be handing a customer our private assessment of
 * them. What remains is what a statement would show: owed, due, paid.
 */

export interface CreditPaymentLine {
  id: string;
  date: string;
  amount: number;
  method?: string;
  /** Balance remaining after this payment. */
  balanceAfter: number;
}

export interface CreditSummary {
  id: string;
  amountOwed: number;
  originalAmount: number;
  dateIssued: string;
  dueDate?: string;
  status: 'Clear' | 'Pending' | 'Overdue';
  payments: CreditPaymentLine[];
}

/** What a new customer tells us when they sign up.
 *  In production this is POST /register; the server creates the CRM customer
 *  and returns the session. */
export interface Registration {
  name: string;
  phone: string;
  type: 'B2C' | 'B2B';
  companyName?: string;
  /** Their home store. FudFarmer has four across two cities, and which one
   *  they use determines what they can actually be sold. */
  storeId: string;
}
