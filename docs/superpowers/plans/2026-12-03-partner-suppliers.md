# Partner suppliers (stage 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Suppliers can be onboarded as Pay up front or Partner (commission 15% or more); partner products are stocked
without cost, can only be sold on credit where the partner agreed, record what we owe on every sale, and roll up into
monthly statements staff pay, with stock value and margin staying correct.

**Architecture:** All rules live in one pure, tested module, `lib/partner-suppliers.ts`. Types and mappers carry the new
fields; the mock API stores partner suppliers, partner stock movements, partner sales and statements in memory and
enforces the same rules as the backend contract. Screens in Suppliers, Inventory and Sales call the rules module; no
screen computes payouts itself.

**Tech Stack:** Next.js 16, React 19, TanStack Query (`hooks/use-queries.ts`), Tailwind v4, the `@/components/app` kit,
`node --test` for `lib/**/*.test.ts`.

**Spec:** `docs/superpowers/specs/2026-12-03-supplier-partners-design.md` (stage 1 sections). Stage 2, the portal, gets
its own plan once this lands.

## Global Constraints

- Mock mode must work end to end (`lib/mock-api/handler.ts`); the Nest API is not in this repo.
- UI: kit components and tokens only, sentence case, no em-dashes, smallest text `text-xs`, WhatsApp only (`AGENTS.md`).
- Never remove a KPI, chart, column or field; record any move in `docs/restoration`.
- Commission: default 15, minimum 15, maximum 100 (whole or decimal percent).
- Months and days are Lagos (`lagosDay` in `lib/period.ts`).
- Money rounded to 2 decimal places (as `money()` in `sales-utils.ts`).
- `npm test` green and `node scripts/check.mjs` exits 0 before every commit that touches UI.
- Copy strings fixed by the spec: "Ade Farms has not agreed to credit sales for Smoked catfish. Take full payment or
  remove it." (with the real names), *Received from partner*, *Returned to partner*, *Partner allows credit sales*,
  *Owed to partners*, *Partner stock at shelf price*, statement states *Open*, *Due*, *Part paid*, *Paid*.

## Review Focus

1. A carton product sold by the kg (or kg product by the carton): the payout must use the list price for the sale unit
   actually sold, not the base price. Test in Task 1.
2. A sale voided after its month is Paid: an adjustment on the next statement, the Paid one unchanged. Test in Task 1.
3. A partner product with its own commission rate next to the partner's: the product's rate wins. Test in Task 1.
4. Partial credit counts as credit for the credit rule (any mode but Full Payment). Test in Task 1.
5. A partner product with 0 average cost must not show 100% margin anywhere (Stock tab, drawer, Retail value strip).
   Test in Task 1 (`partnerMarginPct`), checked on screen in Task 6.

---

### Task 1: The rules module

**Files:**
- Create: `lib/partner-suppliers.ts`
- Test: `lib/partner-suppliers.test.ts`

**Interfaces:**
- Consumes: `lagosDay` from `lib/period.ts`.
- Produces (all exported):
  - `type SupplierTerms = 'upfront' | 'partner'`; `const SUPPLIER_TERMS_LABEL: Record<SupplierTerms, string>`
    (`'Pay up front'`, `'Partner'`); `DEFAULT_COMMISSION = 15`, `MIN_COMMISSION = 15`, `MAX_COMMISSION = 100`.
  - `commissionError(pct: number | undefined | null): string | null`. Messages: `'Enter a commission rate.'`,
    `'Commission must be at least 15%.'`, `'Commission cannot be more than 100%.'`.
  - `effectiveCommission(product: { commissionPct?: number }, supplier: { commissionPct?: number }): number`.
  - `partnerPayout(a: { listUnitPrice: number; quantity: number; commissionPct: number }): number`.
  - `partnerCreditError(lines: { productName: string; partnerName?: string; isPartner: boolean; allowCredit?: boolean }[], paymentMode: string): string | null`.
  - `canChangeProductKind(records: { currentStock: number }[]): boolean`.
  - `statementMonth(date: string | Date): string` (`'2026-11'`).
  - `type StatementLine = { kind: 'sale' | 'loss' | 'adjustment'; date: string; saleId?: string; productId: string; productName: string; quantity: number; unit: string; shelfPrice: number; salesValue: number; commissionPct: number; commission: number; payout: number; location?: string; flag?: 'credit_without_consent'; note?: string }`.
  - `type StatementPayment = { id: string; amount: number; paidOn: string; reference: string; note?: string; recordedBy?: string }`.
  - `type StatementStatus = 'Open' | 'Due' | 'Part paid' | 'Paid'`.
  - `buildStatement(a: { month: string; lines: StatementLine[]; payments: StatementPayment[]; today: string }): { month: string; status: StatementStatus; lines: StatementLine[]; units: number; salesValue: number; commission: number; owed: number; paid: number; balance: number }`.
  - `lateAdjustments(a: { paidMonths: Set<string>; changes: { month: string; line: StatementLine }[]; nextOpenMonth: string }): StatementLine[]`: changes to a Paid month become `kind: 'adjustment'` lines dated in `nextOpenMonth`.
  - `owedToPartners(statements: { status: StatementStatus; balance: number }[]): number` (sums Due and Part paid balances).
  - `partnerStockAtShelf(items: { currentStock: number; partnerSupplierId?: string; unitOfMeasure?: string; baseSellingPrice?: number; cartonPrice?: number }[]): number`.
  - `partnerMarginPct(item: { partnerSupplierId?: string; commissionPct?: number }, supplierCommission?: number): number | null` (null for owned products).

- [ ] **Step 1: Write the failing tests**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  commissionError, effectiveCommission, partnerPayout, partnerCreditError, canChangeProductKind, statementMonth,
  buildStatement, lateAdjustments, owedToPartners, partnerStockAtShelf, partnerMarginPct, type StatementLine,
} from './partner-suppliers.ts';

const line = (o: Partial<StatementLine>): StatementLine => ({
  kind: 'sale', date: '2026-11-03', productId: 'p1', productName: 'Smoked catfish', quantity: 2, unit: 'Kg',
  shelfPrice: 5000, salesValue: 10000, commissionPct: 15, commission: 1500, payout: 8500, ...o,
});

test('commission must be 15 to 100', () => {
  assert.equal(commissionError(undefined), 'Enter a commission rate.');
  assert.equal(commissionError(14.9), 'Commission must be at least 15%.');
  assert.equal(commissionError(101), 'Commission cannot be more than 100%.');
  assert.equal(commissionError(15), null);
  assert.equal(commissionError(22.5), null);
});

test('a product rate overrides the partner rate', () => {
  assert.equal(effectiveCommission({}, { commissionPct: 15 }), 15);
  assert.equal(effectiveCommission({ commissionPct: 25 }, { commissionPct: 15 }), 25);
});

test('payout is list price times quantity less commission, to 2 places', () => {
  assert.equal(partnerPayout({ listUnitPrice: 5000, quantity: 2, commissionPct: 15 }), 8500);
  assert.equal(partnerPayout({ listUnitPrice: 1333.33, quantity: 3, commissionPct: 17.5 }), 3299.99);
});

test('credit is refused for a partner product without consent, naming both', () => {
  const lines = [{ productName: 'Smoked catfish', partnerName: 'Ade Farms', isPartner: true, allowCredit: false }];
  assert.equal(partnerCreditError(lines, 'Full Credit'), 'Ade Farms has not agreed to credit sales for Smoked catfish. Take full payment or remove it.');
  assert.equal(partnerCreditError(lines, 'Partial Credit'), 'Ade Farms has not agreed to credit sales for Smoked catfish. Take full payment or remove it.');
  assert.equal(partnerCreditError(lines, 'Full Payment'), null);
  assert.equal(partnerCreditError([{ ...lines[0], allowCredit: true }], 'Full Credit'), null);
  assert.equal(partnerCreditError([{ productName: 'Hake', isPartner: false }], 'Full Credit'), null);
});

test('kind changes only with no stock at any location', () => {
  assert.equal(canChangeProductKind([{ currentStock: 0 }, { currentStock: 0 }]), true);
  assert.equal(canChangeProductKind([{ currentStock: 0 }, { currentStock: 3 }]), false);
});

test('statement month is the Lagos month', () => {
  assert.equal(statementMonth('2026-11-30T23:30:00.000Z'), '2026-12');
  assert.equal(statementMonth('2026-11-30T10:00:00.000Z'), '2026-11');
});

test('statement status follows the month and payments', () => {
  const lines = [line({}), line({ kind: 'loss', payout: 4250, salesValue: 5000, commission: 750, quantity: 1 })];
  const open = buildStatement({ month: '2026-12', lines, payments: [], today: '2026-12-03' });
  assert.equal(open.status, 'Open');
  assert.equal(open.owed, 12750);
  const due = buildStatement({ month: '2026-11', lines, payments: [], today: '2026-12-03' });
  assert.equal(due.status, 'Due');
  const part = buildStatement({ month: '2026-11', lines, payments: [{ id: 'x', amount: 5000, paidOn: '2026-12-02', reference: 'TRF1' }], today: '2026-12-03' });
  assert.deepEqual([part.status, part.paid, part.balance], ['Part paid', 5000, 7750]);
  const paid = buildStatement({ month: '2026-11', lines, payments: [{ id: 'x', amount: 12750, paidOn: '2026-12-02', reference: 'TRF1' }], today: '2026-12-03' });
  assert.equal(paid.status, 'Paid');
  assert.equal(paid.units, 3);
});

test('a change to a Paid month becomes an adjustment on the next open month', () => {
  const voided = line({ payout: -8500, salesValue: -10000, commission: -1500, quantity: -2, date: '2026-10-12' });
  const out = lateAdjustments({ paidMonths: new Set(['2026-10']), changes: [{ month: '2026-10', line: voided }, { month: '2026-11', line: line({}) }], nextOpenMonth: '2026-12' });
  assert.equal(out.length, 1);
  assert.equal(out[0].kind, 'adjustment');
  assert.equal(out[0].payout, -8500);
  assert.ok(out[0].date.startsWith('2026-12'));
});

test('owed to partners sums unpaid balances of Due and Part paid', () => {
  assert.equal(owedToPartners([{ status: 'Due', balance: 100 }, { status: 'Part paid', balance: 50 }, { status: 'Open', balance: 999 }, { status: 'Paid', balance: 0 }]), 150);
});

test('partner stock is valued at shelf price, carton products by the carton', () => {
  assert.equal(partnerStockAtShelf([
    { currentStock: 4, partnerSupplierId: 's', unitOfMeasure: 'Kg', baseSellingPrice: 5000 },
    { currentStock: 2, partnerSupplierId: 's', unitOfMeasure: 'Cartons', baseSellingPrice: 900, cartonPrice: 20000 },
    { currentStock: -1, partnerSupplierId: 's', unitOfMeasure: 'Kg', baseSellingPrice: 5000 },
    { currentStock: 9, unitOfMeasure: 'Kg', baseSellingPrice: 5000 },
  ]), 60000);
});

test('partner margin is the commission, owned products return null', () => {
  assert.equal(partnerMarginPct({ partnerSupplierId: 's' }, 15), 15);
  assert.equal(partnerMarginPct({ partnerSupplierId: 's', commissionPct: 20 }, 15), 20);
  assert.equal(partnerMarginPct({}, 15), null);
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `node --test lib/partner-suppliers.test.ts`
Expected: FAIL, cannot find module `./partner-suppliers.ts`.

- [ ] **Step 3: Implement `lib/partner-suppliers.ts`** with the signatures above. Pure functions, no imports from
  `@/types` (the enum blocks `node --test`; take plain strings). `buildStatement` is Open when `month >= statementMonth(today)`,
  otherwise Paid when `paid >= owed` and `owed > 0` (or `owed <= 0`), Part paid when `0 < paid < owed`, else Due.

- [ ] **Step 4: Run the tests to see them pass**

Run: `node --test lib/partner-suppliers.test.ts` then `npm test`
Expected: all PASS.

- [ ] **Step 5: Commit** `lib/partner-suppliers.ts lib/partner-suppliers.test.ts`, "Add the partner supplier rules".

### Task 2: Types and mappers

**Files:**
- Modify: `types.ts` (`Supplier`, `InventoryItem`, `StockMovementType`, `Sale['item']`, `SupplierIssue`), `types/api.ts`
  (`ApiSupplier`, `ApiProduct`, `ApiSaleItem`, `ApiStockLog`), `lib/api-mappers.ts` (`mapSupplier`,
  `mapInventoryItem`, `mapSale`, `mapStockLog`), `app/(app)/suppliers/supplier-utils.ts` (`supplierPayload`)
- Test: `lib/partner-suppliers.test.ts` (payload test only; mappers are type-checked)

**Interfaces:**
- Produces:
  - `Supplier.terms: SupplierTerms` (mapper default `'upfront'`), `Supplier.commissionPct?: number`, `Supplier.owed?: number`.
  - `InventoryItem.partnerSupplierId?: string`, `partnerSupplierName?: string`, `commissionPct?: number`, `allowCredit?: boolean`, `compareWithSku?: string`.
  - `StockMovementType.CONSIGNMENT_IN = 'CONSIGNMENT_IN'`, `CONSIGNMENT_RETURN = 'CONSIGNMENT_RETURN'`.
  - `Sale['item']` gains `partnerSupplierId?`, `commissionPct?`, `partnerPayout?`, `creditWithoutConsent?: boolean`.
  - API snake_case twins: `terms`, `commission_pct`, `owed`, `partner_supplier_id`, `partner_supplier_name`, `allow_credit`, `compare_with_sku`, `partner_payout`, `credit_without_consent`.
  - `supplierPayload(form, hubId)` adds `terms` and `commission_pct` (only when partner).
  - A pure `partnerSupplierBody(terms, commissionPct)` in `lib/partner-suppliers.ts` that `supplierPayload` calls: `{ terms: 'upfront' }` or `{ terms: 'partner', commission_pct }`.

- [ ] **Step 1: Failing test** in `lib/partner-suppliers.test.ts`:
  `assert.deepEqual(partnerSupplierBody('upfront', 30), { terms: 'upfront' })` and
  `assert.deepEqual(partnerSupplierBody('partner', 20), { terms: 'partner', commission_pct: 20 })`.
- [ ] **Step 2:** `node --test lib/partner-suppliers.test.ts`, expected FAIL (not exported).
- [ ] **Step 3:** Add the fields, mappers and `partnerSupplierBody`; call it from `supplierPayload`.
- [ ] **Step 4:** `npm test` PASS and `npx tsc --noEmit` clean.
- [ ] **Step 5: Commit** "Carry supplier terms and partner fields".

### Task 3: Mock data and mock API

**Files:**
- Create: `lib/mock-api/partners.ts` (pure helpers over the in-memory arrays), `lib/mock-api/partners.test.ts`
- Modify: `lib/mock-api/data.ts`, `lib/mock-api/handler.ts`, `lib/mock-api/reports.ts` (stock valuation Owner column)

**Interfaces:**
- Consumes: Task 1 rules; Task 2 API types.
- Produces (in `lib/mock-api/partners.ts`):
  - `saveSupplier(list: ApiSupplier[], id: string | null, body: Record<string, unknown>, newId: () => string): { status: number; data: unknown }`: 400 `{ message }` from `commissionError` for partners, persists otherwise; existing suppliers keep `terms: 'upfront'`.
  - `checkStockMove(products: ApiProduct[], body: { item_id?: string; type?: string; quantity?: number; reason?: string }): string | null`: refuses PURCHASE on a partner product ("Smoked catfish is a partner product. Receive it from the partner instead."), CONSIGNMENT_IN/RETURN on an owned product ("Hake Fish is not a partner product."), a negative ADJUSTMENT on a partner product without `reason` ("Give a reason: partner stock lost in our care is paid to the partner.").
  - `checkSale(products, suppliers, body: { payment_mode?: string; item?: { product_id?: string } ; items?: { product_id?: string }[] }): string | null` via `partnerCreditError`.
  - `partnerStatements(db, supplierId: string, today: string): ReturnType<typeof buildStatement>[]` newest first, from partner sale lines (voided excluded), loss adjustments, stored payments and late adjustments.
  - `recordStatementPayment(db, supplierId, month, body: { amount?: number; paid_on?: string; reference?: string; note?: string }, by: string): { status: number; data: unknown }`: 400 when amount ≤ 0 or more than the balance ("Payment is more than the ₦X still owed."), 400 without reference, 404 for an unknown month.
- Data (`data.ts`):
  - two partners: `sup_7` *Ade Farms* (smoked fish, 15%) and `sup_8` *Mama Tee Snacks* (20%), `terms: 'partner'`; every existing supplier `terms: 'upfront'`
  - four partner products with `avg_unit_cost: 0`, one carton product with `allow_credit: true` and `compare_with_sku` of an owned SKU, one with its own 25% rate
  - CONSIGNMENT_IN logs, one CONSIGNMENT_RETURN, one negative ADJUSTMENT with a reason
  - about 30 partner sales over 90 days, with `partner_supplier_id`, `commission_pct`, `partner_payout` and `unit_cost` = payout ÷ quantity (profit = amount − payout); one credit sale of the allow-credit product
  - payments that make last month Paid and the month before Part paid
- Routes:
  - `GET suppliers` includes `terms`, `commission_pct` and `owed`, and supports `?terms=`
  - `POST suppliers` and `PATCH suppliers/:id` go through `saveSupplier`
  - `POST inventory/stock-logs` goes through `checkStockMove` (400 with message)
  - `POST sales` goes through `checkSale`
  - `GET suppliers/:id/purchases` also returns CONSIGNMENT_IN and CONSIGNMENT_RETURN for partners
  - `GET suppliers/:id/statements`, `GET suppliers/:id/statements/:month`, `POST suppliers/:id/statements/:month/payments`
  - `GET suppliers` summary gains `owed_to_partners`

- [ ] **Step 1: Failing tests** in `lib/mock-api/partners.test.ts`, one per behaviour above. For example,
  `saveSupplier([], null, { name: 'X', terms: 'partner', commission_pct: 10 }, id)` returns status 400 with message
  `'Commission must be at least 15%.'`; `checkSale` with a no-credit partner product and `'Full Credit'` returns the
  spec message; `recordStatementPayment` over the balance returns 400; `partnerStatements` for `sup_7` has an Open
  current month and a Paid previous month; a voided partner sale in a Paid month yields an adjustment line in the
  current month.
- [ ] **Step 2:** `node --test lib/mock-api/partners.test.ts`, expected FAIL.
- [ ] **Step 3:** Implement helpers, data and routes.
- [ ] **Step 4:** `npm test` PASS.
- [ ] **Step 5: Commit** "Serve partner suppliers, stock, sales and statements in mock mode".

### Task 4: Onboarding partners in Suppliers

**Files:**
- Modify: `app/(app)/suppliers/supplier-form.tsx`, `supplier-columns.tsx`, `use-supplier-filters.ts`, `page.tsx`,
  `supplier-drawer.tsx`, `supplier-details-tab.tsx`, `supplier-purchases-tab.tsx`, `supplier-performance-tab.tsx`,
  `lib/exports/suppliers.ts` (+ its test), `lib/permissions.ts`, `lib/role-permissions.ts` (labels)

**Interfaces:**
- Consumes: Task 1 `commissionError`, `SUPPLIER_TERMS_LABEL`, `DEFAULT_COMMISSION`; Task 2 fields.
- Produces: permissions `suppliers.manage_terms`, `suppliers.mark_statement_paid` (Company Admin only by default).

Behaviour:
- **Form section *How you work with them*:**
  - a `Segmented` choice, *Pay up front* or *Partner*. A Partner shows *Commission (%)*, prefilled with 15 and
    checked with `commissionError`.
  - Only people with `suppliers.manage_terms` can change it; others see it read-only.
  - Editing a supplier from one type to the other shows a one-line note: "Products already linked keep their type.
    New products follow the new terms."
- **List:** a *Type* column (`Partner · 15%` or `Pay up front`), a *Type* filter in More filters, and a *Type* column in
  the export.
- **Drawer:**
  - the subtitle adds *Partner · 15% commission*
  - for a partner, the primary action reads *Receive stock* (opens the Task 5 receive form) instead of
    *Record purchase*
  - the Purchases tab is labelled *Deliveries* and lists Received from partner and Returned to partner movements,
    each valued at shelf price
  - the *Total spend* stat becomes *Owed now* (the open balance)
  - the Performance tab labels Profit as *Commission*
- **Details tab:** shows the terms and commission.

- [ ] **Step 1: Failing test** in `lib/exports/suppliers.test.ts`: the Type column value for a partner row is
  `'Partner · 15%'` and for an upfront row `'Pay up front'` (via a pure `supplierTermsLabel(s)` in
  `lib/partner-suppliers.ts`, tested there too).
- [ ] **Step 2:** run, expected FAIL.
- [ ] **Step 3:** Implement the form, list, filter, drawer and permission changes.
- [ ] **Step 4:** `npm test`, `node scripts/check.mjs` PASS; in the browser (mock mode), add a partner with 12% (refused
  inline), 18% (saved), see it in the list with the filter, open its drawer.
- [ ] **Step 5: Commit** "Onboard suppliers as partners".

### Task 5: Partner products and partner stock in Inventory

**Files:**
- Create: `app/(app)/inventory/forms/partner-stock-form.tsx` (receive and return in one form with `mode: 'receive' | 'return'`)
- Modify: `create-sku-form.tsx`, `edit-sku-form.tsx`, `adjust-form.tsx`, `stock-tab.tsx`, `product-drawer.tsx`,
  `product-drawer-panels.tsx`, `inventory/page.tsx`, `inventory-utils.ts` (`marginPct`), `movements-tab.tsx`
  (movement labels), `lib/exports/stock.ts` / `lib/exports/inventory.ts` (Partner column)

**Interfaces:**
- Consumes: Task 1 `partnerMarginPct`, `canChangeProductKind`; Task 3 routes.
- Produces: `marginPct(item, supplierCommission?)` returns the partner margin for partner items; `movementLabel(type)`
  maps the two new types to *Received from partner* and *Returned to partner*.

Behaviour:
- **Create and edit SKU:**
  - Choosing a partner supplier marks the product as theirs and shows: *Commission for this product (%)*
    (optional, blank uses the partner's), *Partner allows credit sales* (`Switch`, off) and *Compare with*
    (optional owned SKU, `FilterSelect`).
  - Changing the supplier between a partner and anything else on an existing product is refused unless every
    location has zero stock, with a message.
- **Stock list and drawer:**
  - a *Partner* `StatusBadge` (neutral tone) with the partner's name in the drawer
  - Margin shows the commission
  - the drawer's *Stock value* stat for a partner product reads *Partner stock at shelf price*
- **Actions:**
  - on a partner product, *Receive from partner* and *Return to partner* replace *Record purchase*
  - receive asks for quantity, location, batch, expiry, date and notes, with no cost (shelf price shown, not edited)
  - return asks for quantity and a reason (Unsold, Expired, Damaged, Other)
- **Adjust form:** on a partner product, a reduction requires a reason and shows "This is paid to the partner as a
  loss."
- **Movements tab and filters:** the two new types appear, with labels.

- [ ] **Step 1: Failing test** in `lib/partner-suppliers.test.ts` for `movementLabel` (pure, string in, string out) and
  in a new `app`-free test that `marginPct` returns 15 for a partner item with 0 cost (move `marginPct` logic into
  `lib/partner-suppliers.ts` as `productMarginPct(item, supplierCommission?)` and have `inventory-utils.ts` re-export
  it if the enum import blocks `node --test`).
- [ ] **Step 2:** run, expected FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test`, `node scripts/check.mjs`; in the browser receive 10 kg to a partner product (no cost
  field), return 2 (reason required), try Record purchase on it (refused), see the badge and the 15% margin.
- [ ] **Step 5: Commit** "Stock partner products".

### Task 6: The credit rule and partner figures on sales

**Files:**
- Modify: `app/(app)/sales/use-record-sale.ts` (validation), `app/(app)/sales/sales-import.ts` (row check where rows
  are resolved client-side; otherwise the API contract alone), sale drawer (show *Partner: Ade Farms, owed ₦X* on a
  partner line and the *Credit sale without partner consent* flag)

**Interfaces:**
- Consumes: Task 1 `partnerCreditError`; partner fields from Task 2.

- [ ] **Step 1: Failing test:** already covered by Task 1's `partnerCreditError` tests; add one for the import row
  helper if a client-side row check exists (`partnerImportRowError(row, products, suppliers)`).
- [ ] **Step 2:** run, expected FAIL (only if the import helper is added).
- [ ] **Step 3:** In `validationErrors`, add `errors.paymentMode` from `partnerCreditError` for the selected product and
  mode, ordered before `amount` in `firstError`. Show the API's 400 message on submit as today.
- [ ] **Step 4:** In the browser, choose a no-credit partner product with Full Credit (Save disabled, message shown),
  switch to Full Payment (allowed), choose the allow-credit product with Partial Credit (allowed).
- [ ] **Step 5: Commit** "Refuse credit on partner products without consent".

### Task 7: Monthly statements

**Files:**
- Create: `app/(app)/suppliers/supplier-statements-tab.tsx`, `app/(app)/suppliers/statement-payment-form.tsx`,
  `lib/exports/statements.ts` (+ test)
- Modify: `hooks/use-queries.ts` (`usePartnerStatements(supplierId)`, `usePartnerStatement(supplierId, month)`,
  `useRecordStatementPayment()`), `supplier-drawer.tsx` (Statements tab for partners), `suppliers/page.tsx` (*Owed to
  partners* KPI)

**Interfaces:**
- Consumes: Task 3 routes; Task 1 types `StatementLine`, `StatementPayment`, `StatementStatus`.
- Produces: `STATEMENT_EXPORT_COLUMNS: ExportColumn<StatementLine>[]` (Date, Type, Sale, Product, Quantity, Unit, Shelf
  price, Sales value, Commission %, Commission, Payout, Location, Note).

Behaviour:
- **Statements tab:** a `DataTable` of months (Month, Status as `StatusBadge`: Open neutral, Due warning, Part paid
  warning, Paid success; Owed; Paid; Balance; Paid on).
- **Opening a month** shows:
  - totals as a `KpiStrip`: Units, Sales value, Commission, Owed
  - the lines table, with loss and adjustment lines labelled
  - the payments list
  - *Record payment* (`suppliers.mark_statement_paid`; a `FormSheet` with amount prefilled to the balance, paid on,
    reference and note)
  - *Export*, which uses `useExport` with the statement lines and a title like "Ade Farms statement, November 2026"
- **Suppliers page:** an *Owed to partners* cell in the existing KPI strip. If that strip already has 4 cells, add it to
  a second balanced strip (`kpiRows`) rather than replace one.

- [ ] **Step 1: Failing test** in `lib/exports/statements.test.ts`: a loss line exports Type `'Loss'`, an adjustment
  `'Adjustment'`, a sale `'Sale'`, and Payout as a number.
- [ ] **Step 2:** run, expected FAIL.
- [ ] **Step 3:** Implement hooks, tab, form, KPI.
- [ ] **Step 4:** `npm test`, `node scripts/check.mjs`; in the browser open Ade Farms → Statements, see Open, Paid and
  Part paid months, record a payment for the rest (status becomes Paid), try overpaying (refused inline), export CSV.
- [ ] **Step 5: Commit** "Add partner statements".

### Task 8: Stock value, reports and Explore

**Files:**
- Modify: `app/(app)/_dashboard/stock-totals.ts` and `dashboard-kpis.tsx`, `app/(app)/inventory/stock-summary.tsx`,
  `app/(app)/inventory/inventory-utils.ts` (`stockPosition` gains `partnerShelf` and keeps `cost`/`retail` for owned
  only), `app/(app)/analytics/inventory-tab.tsx`, `lib/mock-api/reports.ts` (Owner column), `lib/explore.ts`
  (Inventory `partnerValue` *Partner Stock Value*; Sales `partnerPayouts` *Partner Payouts*, `commission`
  *Commission Earned*; margin fallbacks), `lib/mock-api/explore.ts`, `lib/reports.ts` if column definitions live there

**Interfaces:**
- Consumes: Task 1 `partnerStockAtShelf`, `partnerMarginPct`.

Behaviour:
- Stock value stays at cost of owned stock. Each place that shows it (Dashboard strip, Inventory position strip,
  Analytics inventory strip) adds *Partner stock at shelf price* in the cell's detail line, for example
  "At average unit cost · ₦1.2M partner stock at shelf price", so no new cell is needed.
- *Retail value* and *potential gross profit* count owned stock only (otherwise partner stock shows as 100% profit),
  with partner stock in the same detail.
- The Stock valuation report gains *Owner* after Location (*FudFarmer* or the partner's name); partner rows show Avg
  cost 0 and Stock value 0, plus a *Shelf value* column for every row.
- Explore: the new measures and the sale-without-lines fallback using `partner_payout`.

- [ ] **Step 1: Failing tests:**
  - `lib/reports.test.ts` or `lib/mock-api/reports.test.ts`: `stock-valuation` has columns ending
    `[..., 'owner', ..., 'shelfValue']`, and a partner row has `value: 0`.
  - `lib/mock-api/explore.test.ts`: `commission` for Sales equals the sum of `amount − partner_payout` over partner
    sales.
  - A test that `stockPosition` (via a pure copy in `lib/partner-suppliers.ts` if needed) keeps partner stock out of
    `cost` and `retail`.
- [ ] **Step 2:** run, expected FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test`, `node scripts/check.mjs`; check the Dashboard, Inventory and Analytics strips at 390 and
  1280 px in both themes.
- [ ] **Step 5: Commit** "Keep partner stock out of stock value and show it beside it".

### Task 9: Docs and final checks

**Files:**
- Create: `docs/features/partner-suppliers.md` (what a person sees, rules, backend contract table, files)
- Modify: `docs/features/README.md` (table and backend rows), `README.md` docs table, `docs/restoration/*` only if a
  figure moved, `docs/system/*.md` call-site counts via `node scripts/gen-docs.mjs`, the spec's status line

- [ ] **Step 1:** Write the docs from what was built.
- [ ] **Step 2:** `npm test`, `node scripts/check.mjs`, `npx tsc --noEmit`, `npm run lint` (note pre-existing errors only).
- [ ] **Step 3:** Browser pass of Tasks 4 to 8 at 390 and 1280 px, light and dark.
- [ ] **Step 4: Commit** "Document partner suppliers".

## Changed after the build (3 Dec)

- **Commission is per product.** A partner supplier has no rate; every partner product needs its own (required, 15%
  or more, starting at 15). `partnerSupplierBody(terms, canSetTerms)` no longer takes a commission;
  `supplierTermsLabel` returns just "Partner"; `productCommissionError` requires a rate. The supplier form's Commission
  field and the list's "Partner · 15%" above describe the first build. `docs/features/partner-suppliers.md` describes
  what is built now.
- **After the final review:** late voids land in the month they happen, negative months carry forward, statements
  follow partner sales (so a switched partner keeps them), the bulk stock form follows the partner rules, and payouts
  use the list price of the unit sold. See the feature page.

