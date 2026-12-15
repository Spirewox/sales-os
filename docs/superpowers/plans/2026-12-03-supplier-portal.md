# Supplier portal (stage 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every supplier, partner or pay up front, can be given a login to a read-only portal that shows their
deliveries, issues, products (stock left and a price comparison) and performance, plus monthly statements for
partners, and never shows our customers, profit, costs, staff or other suppliers.

**Architecture:**
- **Where it lives:** the portal is a separate area of this app, `app/portal/`, with its own sign-in, its own session
  (`PortalAuthProvider`, never the staff `AuthProvider` session) and its own layout. There is none of the Sales OS
  navigation.
- **Where the data comes from:** dedicated `portal/*` API calls.
- **The rules:** what a portal response may contain, how shared products are split and how prices compare live in one
  pure tested module, `lib/portal.ts`.
- **Mock mode:** builds every portal response from the in-memory data through that module. A leak test sweeps every
  response for forbidden fields.
- **Staff side:** the supplier drawer gains a Portal access section, and issues gain a "Note for the supplier".

**Tech Stack:** Next.js 16, React 19, TanStack Query, Tailwind v4, the `@/components/app` kit, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-03-supplier-partners-design.md`, stage 2 sections: Access, Sign-in and session,
Sections, Never in a portal response, the stage 2 backend contract, and the review calls for shared products and issue
notes. Stage 1 (`docs/features/partner-suppliers.md`) is built and pushed; reuse its statements (`partnerStatements`,
`STATEMENT_EXPORT_COLUMNS`) rather than rebuilding them.

## Global Constraints

- Read-only portal: suppliers change nothing (no prices, products, issues, restock requests, messages).
- **Never in a portal response:**
  - customers (names, phones, ids)
  - sale prices actually charged
  - our costs, profit, margin
  - commission earned on pay-up-front products
  - other suppliers' names or ids
  - staff names (agent, reported by, resolved by, recorded by)
  - another supplier's data

  This is enforced where responses are built (allow-lists), never by hiding on screen.
- **Pay-up-front suppliers see no sales value anywhere** (units, sell-through and stock only). Partners see sales value
  at shelf price, never the price charged.
- **Issues:** only the staff-written `supplier_note` reaches the portal, never `description` or `resolution_note`.
- **Shared products (pay up front):** units sold and stock left are split by the supplier's share of units delivered
  (the period for units, all time for stock), and marked "Estimated, shared with other suppliers".
- **Invite links** expire after 7 days. Removing access signs the person out everywhere. Deactivating a supplier
  blocks all its portal users.
- **Mock personas:**
  - an email starting `partner@` signs in to the portal as Ade Farms (partner)
  - `supplier@` signs in as Atlantic Cold Stores (pay up front)
  - mock invites show the link on screen instead of emailing it
- **UI rules** (`AGENTS.md`): kit components and tokens, sentence case, no em-dashes, smallest text `text-xs`.
  Check at 390 and 1280 px in both themes.
- `npm test` green and `node scripts/check.mjs` exits 0 before each UI commit (repoint stale cites with the scratchpad
  `repoint.py`, then `node scripts/gen-docs.mjs`).

## Review Focus

1. **A field leaks through a nested object** (an issue's `reported_by`, a delivery's `agent`, a statement line's
   `saleId` pointing at a sale with a customer). Covered by Task 2's leak test, which walks every key of every portal
   response for both personas.
2. **A pay-up-front supplier sees money derived from sales** (an "average sale" or a chart of revenue). Covered by Task
   1's `upfrontSafe` test and Task 2's leak test on the `supplier@` persona.
3. **A removed person, or one whose supplier was deactivated, keeps using an open session.** Covered by Task 2: `GET
   portal/me` answers 401 for a removed user, and the portal layout sends them to sign-in.
4. **A staff session opens the portal, or a portal session opens Sales OS.** Covered by Task 4: separate storage keys
   and separate providers, and a test of the mock session parsers.
5. **An expired or reused invite link.** Covered by Task 1's `inviteState` test and Task 4's accept-invite page states.

---

### Task 1: The portal rules module

**Files:**
- Create: `lib/portal.ts`, `lib/portal.test.ts`

**Interfaces:**
- Consumes: `lib/partner-suppliers.ts` (`statementMonth`, `shelfUnitPrice`).
- Produces (all exported):
  - `PORTAL_FORBIDDEN_KEYS: readonly string[]`:
    `['customer', 'customer_id', 'customerId', 'customer_name', 'customerName', 'customer_phone', 'amount',
    'amount_paid', 'profit', 'profit_amount', 'profitAmount', 'margin', 'avg_unit_cost', 'unit_cost', 'unitCost',
    'cost', 'agent', 'agent_name', 'agentName', 'reported_by', 'reported_by_name', 'resolved_by', 'recordedBy',
    'description', 'resolution_note', 'discount']`.
  - `findForbiddenKeys(value: unknown, path?: string): string[]`, returning dotted paths such as `'rows.0.customer'`.
  - `UPFRONT_FORBIDDEN_KEYS = ['salesValue', 'revenue', 'earned', 'shelfPrice']` and
    `upfrontSafe(value: unknown): string[]`, the extra keys a pay-up-front response must not hold.
  - `type PriceComparison = { own: number; lowestOther: number | null; position: 'lower' | 'same' | 'higher' | 'none' }`.
    `priceComparison(own: number, others: number[]): PriceComparison` treats a difference under ₦1 as `'same'`.
  - `deliveryShare(deliveredBy: Record<string, number>, supplierId: string): { share: number; shared: boolean }`, where
    share is in 0..1 and `shared` means more than one supplier delivered.
  - `splitByShare(n: number, share: number): number`, rounded to 2 places.
  - `inviteState(invite: { status: 'invited' | 'active' | 'removed'; invitedAt: string; usedAt?: string }, now: Date): 'valid' | 'expired' | 'used' | 'removed'`.
    `INVITE_DAYS = 7`.
  - `inviteError(a: { name: string; email: string }, existing: { email: string; status: string }[]): string | null`.
    Messages: `'Enter their name.'`, `'Enter a valid email.'`, `'This person already has access.'` (an active or
    invited user with the same email, ignoring case).
  - Portal response types used by mock, hooks and screens:
    - `PortalMe = { user: { id; name; email }; supplier: { id; name; terms: 'upfront' | 'partner'; commissionPct?: number } }`
    - `PortalOverview`, `PortalDelivery`, `PortalProduct`, `PortalPerformance`, `PortalIssue`, with the fields listed in
      Task 2.

- [ ] **Step 1: Write the failing tests** (`lib/portal.test.ts`):

```ts
test('finds forbidden keys anywhere in a response', () => {
  assert.deepEqual(findForbiddenKeys({ rows: [{ product: 'x', customer: 'Bisi' }], meta: { agent: { full_name: 'T' } } }), ['rows.0.customer', 'meta.agent']);
  assert.deepEqual(findForbiddenKeys({ rows: [{ product: 'x', units: 2 }] }), []);
});
test('pay up front responses hold no sales money', () => {
  assert.deepEqual(upfrontSafe({ products: [{ units: 3, salesValue: 9000 }] }), ['products.0.salesValue']);
  assert.deepEqual(upfrontSafe({ products: [{ units: 3 }] }), []);
});
test('price comparison', () => {
  assert.deepEqual(priceComparison(4000, [4200, 3900]), { own: 4000, lowestOther: 3900, position: 'higher' });
  assert.deepEqual(priceComparison(4000, [4000.5]), { own: 4000, lowestOther: 4000.5, position: 'same' });
  assert.deepEqual(priceComparison(4000, []), { own: 4000, lowestOther: null, position: 'none' });
  assert.equal(priceComparison(3500, [4000]).position, 'lower');
});
test('delivery share and split', () => {
  assert.deepEqual(deliveryShare({ a: 60, b: 40 }, 'a'), { share: 0.6, shared: true });
  assert.deepEqual(deliveryShare({ a: 10 }, 'a'), { share: 1, shared: false });
  assert.deepEqual(deliveryShare({ b: 10 }, 'a'), { share: 0, shared: true });
  assert.equal(splitByShare(25, 0.6), 15);
  assert.equal(splitByShare(7, 1 / 3), 2.33);
});
test('invite state: 7 days, used, removed', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  assert.equal(inviteState({ status: 'invited', invitedAt: '2026-12-04T12:00:00Z' }, now), 'valid');
  assert.equal(inviteState({ status: 'invited', invitedAt: '2026-12-02T12:00:00Z' }, now), 'expired');
  assert.equal(inviteState({ status: 'active', invitedAt: '2026-12-09T12:00:00Z', usedAt: '2026-12-09T13:00:00Z' }, now), 'used');
  assert.equal(inviteState({ status: 'removed', invitedAt: '2026-12-09T12:00:00Z' }, now), 'removed');
});
test('invite form errors', () => {
  assert.equal(inviteError({ name: '', email: 'a@b.ng' }, []), 'Enter their name.');
  assert.equal(inviteError({ name: 'Ade', email: 'nope' }, []), 'Enter a valid email.');
  assert.equal(inviteError({ name: 'Ade', email: 'ADE@farm.ng' }, [{ email: 'ade@farm.ng', status: 'active' }]), 'This person already has access.');
  assert.equal(inviteError({ name: 'Ade', email: 'ade@farm.ng' }, [{ email: 'ade@farm.ng', status: 'removed' }]), null);
});
```

- [ ] **Step 2:** `node --import ./scripts/test-resolve.mjs --test lib/portal.test.ts`, expecting FAIL (module missing).
- [ ] **Step 3:** Implement `lib/portal.ts`. Keep it pure, with no `@/types` runtime imports.
- [ ] **Step 4:** Run the same test, then `npm test`, expecting PASS.
- [ ] **Step 5: Commit** "Add the supplier portal rules".

### Task 2: Mock portal API, portal users and the leak test

**Files:**
- Create: `lib/mock-api/portal.ts`, `lib/mock-api/portal.test.ts`
- Modify:
  - `types/api.ts`: `ApiPortalUser`; `ApiSupplierIssue.supplier_note` (already present)
  - `lib/mock-api/data.ts`: seed portal users, and supplier notes on two issues
  - `lib/mock-api/handler.ts`: routes
  - `lib/mock-auth.ts` or a new `lib/portal-session.ts`: the portal mock session

**Interfaces:**
- Consumes: Task 1; `partnerStatements` from `lib/mock-api/partners.ts`.
- Produces:
  - `ApiPortalUser = { _id; name; email; supplier_id; status: 'invited' | 'active' | 'removed'; invited_at; used_at?; last_sign_in_at? }`.
  - `lib/portal-session.ts` (pure parse plus storage, mirroring `lib/mock-auth.ts`):
    - key `fudfarmer_portal_session`, holding a portal user id
    - `portalPersonaForEmail(email): 'partner' | 'supplier' | null`
    - `getPortalSession(): string | null` and `setPortalSession(id: string | null)`
  - In `lib/mock-api/portal.ts`, each builder takes `(db, supplierId, q)` and returns the shapes below:
    - **`portalOverview` → `PortalOverview`:**
      - all suppliers: `{ unitsSold, stockLeft, deliveries: { count, value }, trend: { month, units }[] }`
      - partners also get `salesValue` (shelf price × quantity sold) and `earned` (the payout for the period)
      - `deliveries.value` is what we paid (pay up front) or the value at shelf price (partner)
    - **`portalDeliveries` → `PortalDelivery[]`:** `{ id, date, productName, quantity, unit, location, kind: 'delivery' | 'return', price, batch?, expiry?, reason? }`.
      `price` is the price we paid (pay up front) or the shelf price at the time (partner). No `agent` and no `notes`.
    - **`portalProducts` → `PortalProduct[]`:** `{ id, name, sku, unit, stockLeft, stockByLocation: { location, stock }[], low: boolean, sellThrough, lastSold?, estimated: boolean, comparison: PriceComparison }`.
      Shared products are split with `deliveryShare`/`splitByShare`. The comparison uses the supplier's latest
      delivery price (pay up front), or shelf price × (1 − commission) for a partner, against other suppliers' latest
      price for the same SKU, or for the `compare_with_sku` product. The other supplier is never named.
    - **`portalPerformance` → `PortalPerformance`:** `{ unitsSold, transactions, perMonth, lastSold?, sellThrough, bestSeller?: { name, units }, trend: { month, units, salesValue? }[], byProduct: { name, units, transactions, sellThrough, lastSold?, salesValue? }[] }`.
      `salesValue` appears only for partners.
    - **`portalIssues` → `PortalIssue[]`:** `{ id, date, type, severity, productName?, status, note? }`, where `note` is
      `supplier_note` only.
    - **`portalStatements`:** `partnerStatements` for partners, with each line's `saleId` replaced by a short reference
      (`S-` plus the last 5 characters of the sale id) and `recordedBy` dropped from payments. A 404 for pay-up-front
      suppliers.
  - Staff-side helpers:
    - `listPortalUsers(db, supplierId)`
    - `invitePortalUser(db, supplierId, body, now)`: returns the user and `invite_link: '/portal/accept-invite?token=…'`;
      400 from `inviteError`
    - `resendInvite(db, userId, now)`
    - `removePortalUser(db, userId)`: sets status `removed` and ends the session
  - Auth helpers:
    - `portalLogin(db, email, password)`: in mock mode any password; 401 "That email has no portal access." for an
      unknown, removed or inactive-supplier user
    - `acceptInvite(db, token, password, now)`: 400 "This link has expired. Ask FudFarmer to send a new one." / "This
      link has already been used." / "Choose a password of at least 8 characters."
    - `portalMe(db, userId)`: 401 when the user is removed or their supplier is inactive
- Routes:
  - Portal auth: `POST portal/auth/login`, `POST portal/auth/accept-invite`, `POST portal/auth/forgot-password`,
    `POST portal/auth/reset-password`, `POST portal/auth/logout`, `GET portal/me`
  - Portal data: `GET portal/overview`, `portal/deliveries`, `portal/products`, `portal/performance`, `portal/issues`,
    `portal/statements`, `portal/statements/:yyyy-mm`. These read the session from `getPortalSession()` and return 401
    without one.
  - Staff: `GET/POST suppliers/:id/portal-users`, `POST suppliers/:id/portal-users/:userId/resend`,
    `DELETE suppliers/:id/portal-users/:userId`
- **Seed:** an active user at Ade Farms (`partner@adefarms.ng`) and at Atlantic Cold Stores
  (`supplier@atlanticcold.ng`), and an expired invite at Mama Tee Snacks. Supplier notes go on `issue_1` and `issue_3`.

- [ ] **Step 1: Write the failing tests** (`lib/mock-api/portal.test.ts`):
  - **Leak test:** for each persona (`sup_7`, `sup_1`), every builder's JSON has `findForbiddenKeys(...) === []`, and it
    never contains another supplier's `name` or `_id` as a string value.
  - For `sup_1` (pay up front), `upfrontSafe(...)` is `[]` for overview, products and performance.
  - `portalProducts(sup_1)` marks a product also delivered by another supplier `estimated: true`, with `stockLeft`
    below the product's `current_stock`.
  - `portalIssues(sup_1)` returns `note` equal to issue_1's `supplier_note` and no `description`.
  - `portalStatements(sup_1)` gives a 404.
  - `portalMe` gives 401 after `removePortalUser`, and after the supplier is set `is_active: false`.
  - `acceptInvite` on the seeded expired invite gives 400 with the expired message.
  - `invitePortalUser` with an email already active gives 400 "This person already has access."
- [ ] **Step 2:** Run it and expect FAIL.
- [ ] **Step 3:** Implement the builders, helpers, seed and routes.
- [ ] **Step 4:** `npm test` PASS.
- [ ] **Step 5: Commit** "Serve the supplier portal in mock mode".

### Task 3: Staff side: portal access and notes for suppliers

**Files:**
- Create: `app/(app)/suppliers/supplier-portal-access.tsx`, `app/(app)/suppliers/portal-invite-form.tsx`
- Modify:
  - `supplier-details-tab.tsx`: renders the Portal access section
  - `hooks/use-queries.ts`: `usePortalUsers(supplierId)`, `useInvitePortalUser()`, `useResendPortalInvite()`,
    `useRemovePortalUser()`
  - `lib/permissions.ts`: `suppliers.manage_portal` → `manage_supplier_portal`, in the Suppliers group as "Give suppliers
    portal access"
  - `issue-form.tsx` and `supplier-issues-tab.tsx`: Note for the supplier
  - `lib/api-mappers.ts`: `PortalUser`

**Interfaces:**
- Consumes: Task 1 `inviteError`, `inviteState`; Task 2 routes.

Behaviour:
- **Details tab, Portal access section:**
  - the supplier's people: name, email, status as a `StatusBadge` (Invited warning, Active good, Removed neutral), last
    sign-in
  - **Invite to portal** (`FormSheet`: name, email)
  - per person, an `OverflowMenu` with **Resend invite** (invited only) and **Remove access** (destructive, through
    `ConfirmDialog`: "Remove Ade's portal access? They are signed out and can no longer see Ade Farms's portal.")
  - hidden without `suppliers.manage_portal`
  - in mock mode, after an invite the success state shows the link with a copy button: "Mock mode: emails aren't sent.
    Share this link."
- **Issues:** the issue form and the resolve step gain an optional **Note for the supplier** (`Textarea`), hint "The
  only text the supplier sees in their portal." The issue row shows it under the description when set.

- [ ] **Step 1: Failing test:** add to `lib/portal.test.ts` a test of `portalUserLabel(u, now)` (pure, used by the
  section): invited on 4 Dec, now 6 Dec → `'Invited, link expires 11 Dec'`; invited on 1 Dec, now 10 Dec →
  `'Invite expired'`; `'Active'`; `'Removed'`.
- [ ] **Step 2:** run, expecting FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test`, `node scripts/check.mjs`. In the browser, invite someone to Ade Farms (link shown),
  re-invite the same email (refused), remove the seeded user (confirm), and add a supplier note to an issue.
- [ ] **Step 5: Commit** "Give suppliers portal access".

### Task 4: Portal sign-in, session and shell

**Files:**
- Create:
  - `contexts/portal-auth-context.tsx`
  - `hooks/use-portal.ts`: `usePortalMe`, `usePortalLogin`, `usePortalLogout`, `useAcceptInvite`
  - `app/portal/layout.tsx`: provider only
  - `app/portal/(auth)/login/page.tsx`
  - `app/portal/(auth)/accept-invite/page.tsx`
  - `app/portal/(auth)/forgot-password/page.tsx`
  - `app/portal/(auth)/reset-password/page.tsx`
  - `app/portal/(app)/layout.tsx`: the guard and shell
  - `components/portal/portal-header.tsx`
- Test: `lib/portal-session.test.ts`

**Interfaces:**
- Consumes: Task 2's `lib/portal-session.ts` and routes.
- Produces: `usePortalAuth(): { me: PortalMe | null; loading: boolean; login(email, password); logout() }`.

Behaviour:
- **Login** (`/portal/login`): "Sign in to your supplier portal", with email, password, Sign in (Button `loading`) and
  "Forgot password?". Errors come from the API message. Mock mode hint: "Local demo: partner@… signs in as Ade
  Farms, supplier@… as Atlantic Cold Stores."
- **Accept invite:** reads `token`, then shows "Set a password for <supplier>" with password and confirm. The expired,
  used and removed states each show their message, with no form.
- **Forgot and reset password:** mirror the staff pages, posting to the portal endpoints.
- **The shell** (`app/portal/(app)/layout.tsx`):
  - no `me` → `router.replace('/portal/login')`
  - header with the supplier name, "Supplier portal", the person's name and **Sign out**
  - `main` with the same padding as Sales OS
  - no sidebar, location switcher, notifications or AI
- **Separation:** the portal never reads the staff session, and the staff `AppLayout` never reads the portal one.
  Signing out of one leaves the other alone.

- [ ] **Step 1: Failing test** (`lib/portal-session.test.ts`):
  - `portalPersonaForEmail('partner@x')` → `'partner'`, `('supplier@x')` → `'supplier'`, `('admin@x')` → `null`
  - the parser ignores the staff session value `'1'`
- [ ] **Step 2:** run, expecting FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** In the browser:
  - `/portal` with no session goes to `/portal/login`
  - sign in as `partner@adefarms.ng`, and the header shows Ade Farms
  - open `/` in the same tab: the staff login, untouched
  - sign out, then open the seeded expired invite link and see the expired message
- [ ] **Step 5: Commit** "Add portal sign-in".

### Task 5: The portal screens

**Files:**
- Create:
  - `app/portal/(app)/page.tsx`: `PageHeader`, `SectionTabs` (`?tab=`), `PeriodSelect`
  - `app/portal/(app)/overview-section.tsx`, `deliveries-section.tsx`, `products-section.tsx`,
    `performance-section.tsx`, `issues-section.tsx`, `statements-section.tsx`
  - `lib/exports/portal.ts` (+ test)
- Modify: `hooks/use-portal.ts` (`usePortalOverview(period)`, `usePortalDeliveries(period)`, `usePortalProducts()`,
  `usePortalPerformance(period)`, `usePortalIssues()`, `usePortalStatements()`, `usePortalStatement(month)`)

**Interfaces:**
- Consumes: Task 1 types; Task 2 routes; stage 1's `STATEMENT_EXPORT_COLUMNS` and `statementTitle`.
- Produces: `PORTAL_DELIVERY_EXPORT_COLUMNS`, `PORTAL_PRODUCT_EXPORT_COLUMNS`, both without money columns for pay up front
  (`portalProductColumns(terms)`, `portalDeliveryColumns(terms)`).

Behaviour (each section in `SectionErrorBoundary`):
- **Overview:** a `KpiStrip`.
  - Partner: Units sold, Sales value (shelf price), You earn (period), Stock left.
  - Pay up front: Units sold, Stock left, Deliveries (count, with the amount we paid in detail).
  - Plus a monthly trend chart of units, or of sales value for partners.
- **Deliveries:** a `DataTable` of date, product, quantity and unit, location, price, and kind (return as a neutral
  badge with its reason), with Export.
- **Products:** a `DataTable` of product and SKU, stock left (a Low warning badge), sell-through, last sold and price
  comparison ("₦4,000 vs ₦3,900 elsewhere, higher" as text plus a badge: lower good, same neutral, higher warning,
  "No other supplier"). Locations open in an expandable row. "Estimated, shared with other suppliers" sits under
  estimated rows. Export.
- **Performance:** figures (units sold, transactions, sales per month, last sold, sell-through, best seller), a trend
  and a per-product table. Partners also see sales value.
- **Issues:** a `DataTable` of date, type, severity, product, status and the note ("No note from FudFarmer yet" when
  none).
- **Statements (partner only, tab hidden otherwise):** the stage 1 statement list and month view, read-only, without
  Record payment. Export.
- **Empty states:** "No deliveries in this period", "Nothing sold yet", "No issues logged".

- [ ] **Step 1: Failing test** (`lib/exports/portal.test.ts`): `portalProductColumns('upfront')` headers contain no
  'Sales value' and no 'Price'. `portalProductColumns('partner')` contains 'Your price' and 'Lowest other price'.
- [ ] **Step 2:** run, expecting FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test`, `node scripts/check.mjs`. In the browser, as partner and as supplier, check every tab at
  390 and 1280 px in light and dark. Pay up front shows no ₦ figure except deliveries we paid for. Statements are
  hidden for pay up front.
- [ ] **Step 5: Commit** "Add the supplier portal screens".

### Task 6: Docs and final checks

**Files:**
- Create: `docs/features/supplier-portal.md` (what a person sees, rules, backend contract, files)
- Modify: `docs/features/README.md`, `README.md`, the spec's status line, `docs/system/*` counts via
  `node scripts/gen-docs.mjs`

- [ ] **Step 1:** Write the docs from what was built.
- [ ] **Step 2:** `npm test`, `node scripts/check.mjs`, `npx tsc --noEmit`, and eslint on changed files (only errors that
  were already there).
- [ ] **Step 3: Commit** "Document the supplier portal".

## Changed after the build (3 Dec)

- At the user's request the price comparison now **names the cheapest other supplier** (`comparison.lowestSupplier`,
  name only, no link, never an id) and the export gains **Lowest price from**. "No other supplier" moved under the
  price. The Global Constraints and Task 5 text above describe the first build; `docs/features/supplier-portal.md`
  describes what is built now.
- **Commission is per product** (3 Dec): `PortalMe.supplier` no longer has `commissionPct`; each partner product in
  `portal/products` has its own `commissionPct`, shown on the Products tab and in the export.

