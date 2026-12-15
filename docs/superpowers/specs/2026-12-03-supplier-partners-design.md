# Partner suppliers and the supplier portal: design

Date: 3 Dec 2026. Branch `ds/2026-11-23-harden`. Status: approved 3 Dec 2026 ("lets build"). Stage 1 built 3 Dec, see `docs/features/partner-suppliers.md`; stage 2,
the portal, built 3 Dec, see `docs/features/supplier-portal.md`. The user went ahead without answering the last three questions, so my
recommendations for them stand, marked **(call)**: losses in our custody, shared products in the portal, issue notes.

Lines marked **(call)** are decisions I made that the user has not confirmed; everything else the user said or
agreed to in the conversation.

## Why

FudFarmer is starting to work with **partner suppliers**: they put their products on our shelves at a shelf price they
give us, we keep a commission of 15% or more on each sale (agreed **per product**), and we pay them the rest **monthly
for what sold**. Partners
are onboarded in the Sales OS Suppliers module.

Every supplier on the platform today is the other kind: **pay up front**. We buy their stock before we pick it up and
keep the whole margin. They stay exactly as they are.

**Both kinds get a supplier portal**, a login of their own where they see what FudFarmer records about their products:
deliveries, issues, products, performance and stock left. Partners also see their monthly statements. Neither kind
ever sees our profit or our customers.

## Goals

1. When adding a supplier, choose **Pay up front** or **Partner**. Existing suppliers are Pay up front. Each partner
   product carries its own commission.
2. Partner products live in Inventory like any other product, received without cost, with stock we can return.
3. A partner product can be sold on credit only if the partner agreed for that product (bulk products).
4. Each partner gets a monthly statement of what sold and what we owe, which staff mark Paid.
5. Profit, margin and stock value in Sales OS stay correct with partner stock in the mix.
6. Any supplier, new or already onboarded, can be given portal access.
7. The portal shows each supplier their deliveries, issues, products (with a price comparison), performance and stock
   left; partners also see statements. Customers and our profit are never shown.

## Non-goals

- Paying partners through the app. Staff pay by their usual means and record it.
- Partners or suppliers changing anything: prices, products, issues. The portal is read-only.
- Restock requests, messaging or notifications from the portal.
- Commission that varies by location or by time of year.
- Invoices or statements for pay-up-front suppliers.

## Anti-goals (failure even if it works)

- A supplier sees any customer, our profit, margin or costs, another supplier's name, or staff names. This must be
  enforced by the API, not only left off the screen.
- A pay-up-front supplier sees sales value (what we sold their products for). Knowing what we paid them, they could work
  out our profit.
- Existing suppliers' figures, or the business's profit and stock value, change because partner stock arrived.
- A KPI, chart, column or field disappears from Sales OS (project rule). Where a figure changes meaning, the old one
  stays visible somewhere and the move is recorded in `docs/restoration`.

## Constraints

- Next.js 16 front end in this repo; the Nest API is not here. Everything must work in **mock mode**
  (`lib/mock-api/handler.ts`) and ship with a backend contract, as the November features did (`docs/features/`).
- The design system rules in `AGENTS.md`: kit components, tokens, sentence case, no em-dashes, WhatsApp only.
- Feature rules in pure, tested `lib/` modules (`npm test`); `node scripts/check.mjs` exits 0.
- Money is naira, days are Lagos days (`lib/period.ts`).

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | The portal is a separate area of this app, `/portal`, with its own sign-in, layout and dedicated `portal/*` API calls that only return supplier-safe fields for the signed-in supplier. | Reuses the design system, exports, mock mode and the Performance maths; one codebase and deploy. Needs a second kind of account (supplier users) on the backend. |
| B | A separate portal app built on `@spirewox/ui`, on its own address. | Fully apart from staff code, but sign-in, mock data, formatting and exports are rebuilt; about twice the setup for the same screens. Same backend work. |
| Rejected | Suppliers as ordinary Sales OS users with a limited role. | Existing endpoints return customers, costs and profit; hiding them would depend on every screen filtering. One miss leaks data. |

The user chose **A**.

## Stages

1. **Partner suppliers in Sales OS:** supplier types, partner stock, the credit rule, sale accounting, statements.
2. **The portal**, which reads what stage 1 records.

Each stage is shippable alone. Stage 2 depends on stage 1's data.

## Stage 1: partner suppliers in Sales OS

### Supplier terms

- The supplier form gains **How you work with them**: *Pay up front* (default; today's behaviour) or *Partner*.
- **Commission is agreed per product** (the user, 3 Dec, replacing the first build's single rate per partner with a
  product override). Every partner product has its own rate, required, starting at 15%. **(call)** It cannot go below
  15% or above 100%, following "15% or more". A partner supplier has no rate.
- Existing suppliers are *Pay up front* on migration.
- The Suppliers list shows the type (a column and a filter). The drawer header shows *Partner*.
- **(call) Changing type later:** allowed. Products already linked keep the kind they are; products added afterwards
  take the new kind. A product's kind can change only when its stock is zero at every location, so one product never
  holds owned and partner stock at the same time.

### Partner products

- A partner product is an ordinary Inventory item with `partner_supplier_id` set. It has exactly one partner.
- **(call) A product is its SKU.** Inventory keeps one record per SKU per location. The kind (owned or partner), the
  partner, the commission and *Partner allows credit sales* belong to the SKU and are the same at every
  location. Transfers move partner stock between locations as they do owned stock. "Per location" in the portal
  means per record of that SKU.
- Its **selling price is the partner's shelf price** (`base_selling_price`, and `carton_price` where it sells by the
  carton). Price history already records changes.
- It shows a **Partner** label (with the partner's name) in the Stock list, the product drawer and pickers.
- **Partner allows credit sales**: a switch on each partner product, off by default, turned on at onboarding for the
  bulk items the partner agreed to sell on credit.
- Its average unit cost is 0: we paid nothing for it.
- **(call) Margin for partner products is the commission rate.** Screens that work out margin from average cost rather
  than from sales show the commission as the margin and the payout as the cost: Stock tab and product drawer margin,
  Explore's Avg Margin %, Potential Profit, Retail Value, and Explore's fallback for sales without lines
  (`lib/explore.ts`). Otherwise a 0 cost would show 100% margin.

### Partner stock movements

Two new movement types, shown in Stock movements and the product drawer:

- **Received from partner** (`CONSIGNMENT_IN`): adds units, no cost. Records partner, location, quantity, shelf price at
  the time, batch and expiry as purchases do.
- **Returned to partner** (`CONSIGNMENT_RETURN`): removes units, for unsold, expired or damaged stock. Records a reason.

**(call) Losses in our custody are ours to pay.** A negative adjustment on partner stock (theft, damage, count
shortfall, internal use, an expensed write-off) needs a reason, and adds a **Loss** line to that month's statement at
shelf price × (1 − commission), with the same cost recorded against us. Expired or unsold stock goes back with
*Returned to partner*, which we don't pay for. A positive adjustment (a count surplus) adds no line.

A partner product cannot be *purchased* (no PURCHASE movement), and a pay-up-front product cannot be received from a
partner. Transfers, adjustments and sales work as for any product.

### The credit rule

- A sale with payment mode **Full Credit** or **Partial Credit** that includes a partner product without *Partner allows
  credit sales* is refused: "Ade Farms has not agreed to credit sales for Smoked catfish. Take full payment or remove
  it."
- Applies to Add sale and sales import (the row is rejected with that reason) in this app.
- The API refuses it too (400), so a bypassed screen cannot record one.
- **(call) Tills:** selling at the till happens in a separate till app that isn't in this repo, so changing it is out
  of scope here. The contract asks the API to refuse such a sale made online. A sale that was made **offline** and
  syncs later has already happened, so it is **accepted and flagged** ("Credit sale without partner consent") on the
  sale and on the partner's statement line for staff to follow up. The partner is paid for it as normal.
- **(call) Kitchen:** kitchen jobs and meals don't take stock out of Inventory (ingredients have no product link), so
  they are outside the credit rule and statements.

### What a partner sale records

- Each sale line of a partner product records, at the time of sale:
  - `partner_supplier_id`
  - `commission_pct`
  - `partner_payout`: the list price for that line (shelf price × quantity, in the sale unit) × (1 − commission).
- **Discounts are absorbed by FudFarmer:** the payout uses the shelf price, not the price actually charged.
- **The line's cost is the payout** (`unit_cost` = payout ÷ quantity). Gross profit on a partner line is therefore
  our commission, less any discount. Every existing profit and margin figure (dashboard, analytics, reports, Explore)
  stays correct without special cases.
- A credit sale of a partner product counts in the month of the sale, not when the customer pays. We carry the
  collection risk.

### Monthly statements

- One **statement per partner per calendar month** (Lagos days).
  - The current month is **Open**: its running total updates as sales are made.
  - Once the month ends it is **Due**.
  - Staff **record a payment** with the amount, date, reference and note; who recorded it is kept. **(call)** A
    statement can be paid in parts: it is **Part paid** until payments reach the amount owed, then **Paid**.
- **Lines:** every partner sale line in the month. Each has date, sale reference, product, quantity and unit, shelf
  price, sales value at shelf price, commission %, commission and payout. Also the location. No customer.
- **Totals:** units, sales value at shelf price, commission, amount owed.
- **(call) Late changes:** a sale voided, edited or returned after its month is Paid adds an **adjustment** line to the
  partner's next statement (negative or positive). A Paid statement never changes. Before payment, the Due statement
  simply reflects the change.
- **Where staff see them:** a **Statements** tab in a partner's supplier drawer (list by month: status, amount owed,
  paid date; open one for its lines). Export (PDF, Excel, CSV) uses the shared Export button. **Mark as paid** is in
  the statement view.
- **Suppliers page:** a figure **Owed to partners** (the unpaid balance of every Due and Part paid statement), next to
  the existing KPIs.

### Money figures elsewhere

- **Stock value** (dashboard, Inventory summary, Stock valuation report, Explore *Stock Value*) counts **owned stock
  only**, because partner stock isn't ours.
- A new figure **Partner stock at shelf price** sits next to stock value wherever stock value appears, so the total
  stock on hand is still visible.
- The Stock valuation report gains an **Owner** column (*FudFarmer* or the partner's name). Partner rows show 0 cost
  and their shelf value.
- Explore gains Inventory measures *Partner Stock Value* and Sales measures *Partner Payouts* and *Commission Earned*.
  **(call)**
- A partner's **Performance tab** in Sales OS keeps every figure. Its "Profit" for partner products is our commission
  (from the sale cost above). **(call)** It is labelled *Commission* for partners.
- Existing pay-up-front suppliers' screens are unchanged.

### Permissions (new)

- `suppliers.manage_terms`: set type and commission (Company Admin by default).
- `suppliers.mark_statement_paid` (Company Admin by default).
- `suppliers.manage_portal`: invite and remove portal users (Company Admin by default).

Who can receive or return partner stock follows the existing inventory movement permissions.

## Stage 2: the portal

### Access

- On any supplier's drawer, **Portal access** lists the supplier's portal users (name, email, status: Invited, Active,
  Removed; last sign-in).
- **Invite to portal** asks for name and email and sends an email link. The person sets a password and signs in.
- **(call)** Links expire after 7 days; **Resend invite** sends a fresh one.
- **Remove access** signs them out everywhere and blocks sign-in.
- A supplier can have several people. Deactivating a supplier blocks all its portal users.

### Sign-in and session

- `/portal/login`, `/portal/accept-invite?token=…`, `/portal/forgot-password`, `/portal/reset-password`.
- A **separate session** from staff: a portal session is refused by every staff endpoint, and a staff session doesn't
  open the portal. A person who is both signs in to each separately.
- The portal has its own layout:
  - a header with the supplier's name, the person's name and Sign out
  - tabs for its sections
  - none of the Sales OS navigation, location switcher or AI features

### Sections

| Section | Pay up front | Partner |
|---|---|---|
| **Overview** | Units sold, stock left, deliveries this period (count and amount we paid them), monthly units trend | Units sold, sales value at shelf price, earned this month (sales value less commission), stock left, monthly trend |
| **Deliveries** | Every purchase from them: date, product, quantity, unit, location, price we paid, batch, expiry | Every *Received from partner* and *Returned to partner*: date, product, quantity, location, shelf price at the time, reason for returns |
| **Products** | Each product: stock left (total and per location), low stock flag, sell-through, last sold, **price comparison** | Same |
| **Performance** | The Performance tab's figures **without any money**: units sold, transactions, sales per month, last sold, sell-through, best seller by units, trend by units, per-product table by units | The Performance tab's figures **without profit and margin**: also sales value at shelf price |
| **Issues** | Issues logged against them: date, type, severity, product, description, status, resolution | Same |
| **Statements** | Not shown | Monthly statements as above, with lines, commission, owed, Paid or Due, payment date and reference; PDF and Excel |

- **Price comparison:** each product shows the supplier's price to us next to the **lowest price another supplier
  gives us for the same product** (same SKU), marked lower, same or higher.
  - **(call)** A partner's goods usually have their own SKU, so a partner product can be given a **Compare with**
    product (an owned SKU) in Sales OS. Without one, it shows "No other supplier".
  - The cheapest other supplier is **named** (changed 3 Dec at the user's request), as plain text with no link to their
    profile and never their id.
  - "No other supplier" when there is none.
  - A pay-up-front supplier's price is their latest delivery price.
  - **(call)** A partner's price is what we pay per unit: shelf price × (1 − commission).
- **(call) Shared products (pay up front):** when several suppliers deliver the same SKU, each supplier's portal
  shows that product's units sold and stock left **split by their share of all units delivered** (all time, for both
  units sold and stock left), marked "Estimated, shared with other suppliers". Other suppliers are never named.
- **(call) Issue notes:** an issue gains a **Note for the supplier**, written by staff, and that is the only text the
  portal shows. Internal description and resolution notes never reach the portal. Issues without a supplier note show
  type, severity, product, date and status only.
- **(call) Partners see sales value at the shelf price, not the price actually charged.** That ties every figure to
  their statement and doesn't reveal discounts.
- The period follows the shared `PeriodSelect` presets. Figures cover all locations; location appears per row where
  listed above.
- Lists export through the shared Export button.

### Never in a portal response

Customers (names, phones, any id), sale prices actually charged, our costs, profit, margin, commission earned on
pay-up-front products, other suppliers' ids (a name appears only as the source of the lowest price), staff names (agent, reported by, resolved by), and data from any
other supplier. The `portal/*` endpoints build responses from an allow-list of fields, scoped by the session's
supplier. The client never filters.

## Backend contract (summary; full tables go in `docs/features/` when built)

**Stage 1**
- `ApiSupplier`
  - `terms: 'upfront' | 'partner'`
  - `commission_pct?: number`
  - `owed?: number` on partners
- `ApiProduct`
  - `partner_supplier_id?`
  - `commission_pct?`
  - `allow_credit?: boolean`
- Stock movement types `CONSIGNMENT_IN`, `CONSIGNMENT_RETURN` (`reason` on returns).
- Sale lines: `partner_supplier_id`, `commission_pct`, `partner_payout`. `unit_cost` for partner lines = payout per
  unit. 400 on the credit rule.
- `GET suppliers/:id/statements`, `GET suppliers/:id/statements/:yyyy-mm` (lines and adjustments),
  `POST suppliers/:id/statements/:yyyy-mm/payments` (`amount`, `paid_on`, `reference`, `note`).
- `ApiSupplierIssue.supplier_note?: string`. Adjustment movements on partner stock carry `reason`; statements carry
  `loss` lines.
- `ApiProduct.compare_with_sku?` for partner products. Synced offline sale lines may carry `credit_without_consent: true`.

**Stage 2**
- Staff side:
  - `GET suppliers/:id/portal-users`
  - `POST suppliers/:id/portal-users` (name, email)
  - `POST …/:userId/resend`
  - `DELETE …/:userId`
- Portal auth:
  - `POST portal/auth/login`
  - `POST portal/auth/accept-invite`
  - `POST portal/auth/forgot-password`
  - `POST portal/auth/reset-password`
  - `POST portal/auth/logout`
  - `GET portal/me` → `{ user, supplier: { name, terms } }`
- Portal data, each scoped to the session's supplier, with `period`, `date_from` and `date_to` where relevant:
  - `GET portal/overview`
  - `GET portal/deliveries`
  - `GET portal/products`
  - `GET portal/performance`
  - `GET portal/issues`
  - `GET portal/statements` and `GET portal/statements/:yyyy-mm` (partners; 404 for pay up front)

## Mock mode

- Sample data gains one or two partner suppliers with products, partner deliveries, a return, sales including a credit
  sale of a bulk product, and a Paid and a Due statement.
- **(call)** Portal personas:
  - an email starting `partner@` signs in to the portal as a partner's person
  - an email starting `supplier@` signs in as a pay-up-front supplier's person
  - invites in mock mode show the link on screen instead of emailing it

## Left to the builder

Screen layout within the design system kit, component choice, file structure, how the statement view and portal pages
are laid out, the exact wording of empty and error states (sentence case, no em-dashes), and test cases.

## Changed after the build: commission per product (3 Dec)

At the user's request, commission is agreed **per product**, not per partner. A partner supplier has no rate; every
partner product carries its own (required, 15% or more, starting at 15). The supplier form, list, drawer, export and
portal now say just "Partner", and the portal shows each product's commission. Products saved before this fall back
to the partner's old rate until edited. `docs/features/partner-suppliers.md` describes what is built.

