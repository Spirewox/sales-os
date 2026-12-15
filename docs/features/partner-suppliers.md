# Partner suppliers

FudFarmer works with two kinds of supplier:

- **Pay up front:** we buy their stock before we pick it up and keep the whole margin. Every supplier before 3 Dec 2026
  is this kind, and nothing changes for them.
- **Partner:** they put products on our shelves at a shelf price they give us. We keep a commission, **agreed for each
  product** (15% or more), on each sale and pay them the rest **monthly for what sold**.

Design: [2026-12-03-supplier-partners-design.md](../superpowers/specs/2026-12-03-supplier-partners-design.md). Plan:
[2026-12-03-partner-suppliers.md](../superpowers/plans/2026-12-03-partner-suppliers.md). This page is stage 1, partners
inside Sales OS. Stage 2, the supplier portal for both kinds, is [supplier-portal.md](supplier-portal.md).

## What a person sees

### Suppliers

- **Add or edit a supplier:** *How you work with them*, either **Pay up front** or **Partner**. A partner has no rate
  of its own: "The commission rate is set
  on each of their products (15% or more), when you accept a product they offer or add one in Inventory."
  Only people with *Set partner terms and commission* can change the terms; others see them read-only. Switching an
  existing supplier says "Products already linked keep their type. New products follow the new terms."
- **List:** a partner's type reads "Producer · Partner". *More filters* → **Terms** (Pay up front, Partners), and
  the export has **Terms** and **Owed to partner** columns.
- **Supplier base strip:** a fourth figure, **Owed to partners**, the unpaid balance of every Due and Part paid
  statement. Clicking it shows the partners.
- **No purchase in 60 days** counts only suppliers we buy from: partners are never purchased from.
- **A partner's drawer:**
  - the subtitle ends "Partner"
  - the first stat is **Owed now** instead of Total spend; Orders and Last purchase read **Deliveries** and
    **Last delivery**
  - **Receive stock** replaces Record purchase
  - the Purchases tab is **Deliveries**: stock received from and returned to the partner, valued at shelf price
  - a **Statements** tab
  - **Products** lists every product they sell through us with its shelf price, commission rate, what they earn,
    deliveries, quantity received and share sold, plus products they have offered (15 Dec; see [supplier-products.md](supplier-products.md))
  - Performance labels Gross profit **Commission earned** and Cost of goods **Owed to partner**
  - Details shows the terms

### Inventory

- **Create SKU:** choosing a partner as the supplier makes it a partner product. **Partner terms** appear:
  - **Commission rate (%)**, required, starting at 15 and never below it (changed 3 Dec: commission is agreed per
    product; until then a partner had one rate that a product could override)
  - **Partner allows credit sales**, off by default, turned on for the bulk products the partner agreed to sell on
    credit
  - **Compare with**, an owned product for the portal's price comparison

  The opening stock has no cost field. **Edit SKU** shows the same partner terms.
- **Stock list:** a **Partner** badge on the product. Margin shows the commission rate, labelled
  "commission", not 100%. The row action is
  **Receive**, and ⋯ has **Return to partner**.
- **Product drawer:**
  - the subtitle adds "partner stock from Ade Farms"
  - the stats are On hand, **Partner stock at shelf price** and **Commission rate**
  - **Receive from partner** replaces Purchase, and ⋯ has **Return to partner**
- **Receive from partner:** quantity, delivered on, expiry and notes. There is no cost, and the review reads "Cost:
  None. Paid monthly when it sells".
- **Return to partner:** quantity, a reason (Unsold, Expired, Damaged, Other) and notes. It can't be more than is on
  hand.
- **Adjust stock** that removes partner stock says the amount is added to the partner's statement as a loss, and the
  review shows "Owed to Ade Farms".
- **Stock movements** show *Received from partner* and *Returned to partner*. The stock export adds **Owner**
  (FudFarmer or the partner).
- **Purchase stock** never lists partner products.

### Sales

- **Record sale:** choosing *On credit* or *Part paid* for a partner product the partner hasn't agreed to sell on
  credit shows "Ade Farms has not agreed to credit sales for Smoked Catfish (Ade Farms). Take full payment or remove
  it." under the payment choice, and the sale can't be saved.
- **Sale detail:**
  - a partner product shows how much is owed to the partner and the commission kept
  - its unit cost reads **Owed per unit**
  - a till sale that synced after being sold on credit without consent is flagged

### Statements

- **One statement per partner per calendar month** (Lagos days):
  - the current month is **Open**
  - a month that has ended is **Due**
  - a month with some payment is **Part paid**
  - a month paid in full is **Paid**
- **The list** shows Month, Status, Owed, Paid, Balance and Paid on. Opening a month shows:
  - totals: Sales (with the quantity sold per unit, decimals kept), Sales value at shelf price, Commission, Owed
  - the payments
  - the lines: date, product, quantity, sales value, commission and payout. Losses and adjustments are labelled
- **Record payment** (for *Record partner payments*): amount (the balance, or less for a part payment), paid on,
  reference and note. More than the balance is refused.
- **Export** (Excel, CSV, PDF) gives the month's lines, titled "Ade Farms statement, November 2026".

### Stock value

- **Stock value** (Dashboard, Inventory, Analytics → Inventory) counts only stock we own, because partner stock is
  the partner's until it sells. Each place adds "plus ₦300k partner stock at shelf price" to the figure's detail, so
  the stock on hand is still visible.
- **Retail value** and **potential gross profit** count owned stock only.
- **Stock valuation report:** an **Owner** column, partner rows at 0 cost, and a **Shelf value** column with a total.
- **Stock movements report:** **From partners** and **Back to partners** columns.
- **Explore:** Sales gains *Partner Payouts* and *Commission Earned*; Inventory gains *Partner Stock Value*.

## Rules

All of these live in `lib/partner-suppliers.ts` (tested).

- **Commission:** set on each partner product, 15 to 100 (`productCommissionError`). A product saved before that falls
  back to its partner's old rate, then 15% (`effectiveCommission`), until it is next edited.
- **What we owe for a sale line:** the list price for the unit sold × quantity × (1 − commission), to 2 places
  (`partnerPayout`). The list price follows the sale unit: by the carton at the carton price, by the kg at the base
  price (`listUnitPriceForSaleUnit`).
  - FudFarmer absorbs discounts: the payout uses the shelf price, not the price charged.
  - The line's **cost is the payout**, so gross profit on a partner line is our commission, and every existing profit
    figure stays right.
- **Credit:** any payment mode but Full Payment is credit (`partnerCreditError`). A credit sale counts in the month of
  the sale, not when the customer pays; we carry the collection risk.
- **Statements** (`buildStatement`):
  - Open while the month runs, then Due, Part paid or Paid by payments
  - a sale voided after its month was **Paid** stays on that statement and is reversed as an **adjustment** in the
    month it was voided, where it stays (`lateAdjustments`); a Paid statement never changes
  - a sale voided while its month was still owed (Open, Due or Part paid) simply drops off that statement
  - a month that ends owing less than nothing (a reversal with no sales against it) carries the amount to the next
    month as "Carried from …" (`carryNegativeBalances`)
  - statements follow the partner's sales, so a partner later switched to Pay up front keeps its statements and Owed
    figure until they are settled
- **Losses:** partner stock removed by an adjustment (theft, damage, count shortfall) is a **Loss** line at shelf
  price less commission. Stock returned to the partner is not paid for.
- **Changing kind:** a product changes between owned and partner only with no stock at any location
  (`canChangeProductKind`). The SKU forms don't offer it today.
- **Margin** for a partner product is its commission (`productMarginPct`). Stock value splits owned and partner stock
  (`stockValueSplit`).

## Backend contract

| Item | Shape and behaviour |
|------|---------------------|
| `ApiSupplier.terms` | `'upfront' \| 'partner'`. Existing suppliers `upfront`. `GET suppliers?terms=` filters. |
| `ApiSupplier.commission_pct` | No longer set: commission is per product. Kept only as the fallback rate for partner products saved before 3 Dec. `terms` needs `manage_supplier_terms`; the form leaves it out for anyone without it. |
| `ApiSupplier.owed` | Read only, on any supplier with partner sales (a partner switched to pay up front included): the unpaid balance of Due and Part paid statements. `GET suppliers` summary gains `owed_to_partners`. |
| `ApiProduct.partner_supplier_id`, `partner_supplier_name` | Set on a partner product. Accepted on `POST inventory` and `PATCH inventory/:id` with `avg_unit_cost: 0`. |
| `ApiProduct.commission_pct` | **Required** on a partner product, 15 to 100: 400 "Enter a commission rate." / "Commission must be at least 15%." on `POST inventory` and `PATCH inventory/:id`. `partner_commission_pct` is no longer sent. |
| `ApiProduct.allow_credit`, `compare_with_sku` | Boolean, default false; an owned SKU or null. |
| Movement types `CONSIGNMENT_IN`, `CONSIGNMENT_RETURN` | On `POST inventory/stock-logs`. `unit_cost` 0, `unit_price` the shelf price, `supplier_id` the partner. Returns carry `reason` and a negative quantity. 400 on `PURCHASE` of a partner product ("Smoked Catfish is a partner product. Receive it from the partner instead.") and on `CONSIGNMENT_*` for an owned product. |
| Adjustments of partner stock | A reduction needs a reason (400 "Give a reason: partner stock lost in our care is paid to the partner."), sent as `reason` on `inventory/stock-logs` or in `notes` on `inventory/batch`. Each adds a loss line to that month's statement. |
| `POST inventory/batch` | The same partner rules as `inventory/stock-logs`, for every row in `updates`: no `PURCHASE` of a partner product, no `CONSIGNMENT_*` for an owned one, a reason for reducing partner stock. |
| Sale lines | Partner lines record `partner_supplier_id`, `commission_pct`, `partner_payout` at the time of sale, from the list price for the sale unit; `unit_cost` = payout ÷ quantity. |
| `PATCH sales/:id` | Recomputes `partner_payout` from the edited quantity and unit. A change to a sale in a Paid month leaves that statement as it was and adds the difference as an adjustment in the month of the edit. |
| `ApiSale.voided_at` | When a sale was voided. The reversal of a partner sale voided after its month was Paid lands in that month and never moves; `updatedAt` must not be used. |
| Credit rule | `POST sales` (and `sales/import/validate` rows) with a payment mode other than Full Payment and a partner product without `allow_credit`: 400 with the message above. A till sale that syncs after being sold offline is accepted and flagged `credit_without_consent: true`. |
| `GET suppliers/:id/statements` | `{ data: Statement[] }`, newest first, without `lines`, current month included. Empty for a supplier with no partner sales. |
| `GET suppliers/:id/statements/:yyyy-mm` | `{ data: Statement }` with `lines`. |
| `Statement` | `{ month, status: 'Open' \| 'Due' \| 'Part paid' \| 'Paid', lines: Line[], units, salesValue, commission, owed, paid, balance, payments: { id, amount, paidOn, reference, note?, recordedBy? }[] }` (camelCase, as saved reports). |
| `Line` | `{ kind: 'sale' \| 'loss' \| 'adjustment', date, saleId?, productId, productName, quantity, unit, shelfPrice, salesValue, commissionPct, commission, payout, location?, flag?: 'credit_without_consent', note? }` |
| `POST suppliers/:id/statements/:yyyy-mm/payments` | `{ amount, paid_on, reference, note? }` → the statement. 400 for the open month, amount ≤ 0, more than the balance ("Payment is more than the ₦X still owed."), no reference; 404 for an unknown month. Needs `record_partner_payments`. |
| Stock valuation report | Columns gain `owner` (after location) and `shelfValue` (last); partner rows `avgCost` and `value` 0; totals `value` and `shelfValue`. |
| Stock movements report | Columns gain `fromPartner` and `toPartner` after `purchased`. |
| Explore | Sales measures `partnerPayouts`, `commission`; Inventory measure `partnerValue`. Inventory `retail` and `potentialProfit` exclude partner stock; partner `margin` is the commission. |
| Permissions | `suppliers.manage_terms` (`manage_supplier_terms`), `suppliers.mark_statement_paid` (`record_partner_payments`); Company Admin by default. |

## Mock mode

- Two partners: **Ade Farms** (15%: smoked catfish and a stockfish bale that may go on credit and compares with Hake
  Fish) and **Mama Tee Snacks** (20%: coconut candy at its own 25%, kokoro sticks).
- They come with deliveries, a return, a loss, about 30 sales including one credit sale, and payments:
  - Ade Farms: last month Paid with a sale voided after payment, so this month has an adjustment; the month before
    Part paid
  - Mama Tee: last month Due, the month before Paid
- Saved suppliers and payments last until a full reload.

## Files

- Rules: `lib/partner-suppliers.ts`.
- Mock mode: `lib/mock-api/partners.ts`, `lib/mock-api/data.ts`, `lib/mock-api/handler.ts`, `lib/mock-api/reports.ts`,
  `lib/mock-api/explore.ts`.
- Suppliers screens: `app/(app)/suppliers/`, namely `supplier-form`, `supplier-columns`, `use-supplier-filters`,
  `use-supplier-list`, `page`, `supplier-drawer`, `supplier-details-tab`, `supplier-purchases-tab`,
  `supplier-performance-tab`, `supplier-statements-tab` and `statement-payment-form`.
- Inventory screens: `app/(app)/inventory/forms/`, namely `partner-product-fields`, `partner-stock-form`,
  `create-sku-form`, `edit-sku-form` and `adjust-form`; also `stock-tab`, `product-drawer`, `movements-tab` and
  `inventory-utils`.
- Sales screens: `app/(app)/sales/use-record-sale.ts`, `add-sale-modal.tsx`, `sale-detail-tabs.tsx`.
- Exports: `lib/exports/statements.ts`, `suppliers.ts`, `stock.ts`, `inventory.ts`.
- Hooks: `usePartnerStatements`, `usePartnerStatement` and `useRecordStatementPayment` in `hooks/use-queries.ts`.
