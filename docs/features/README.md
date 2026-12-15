# Features added in November and December 2026

Branch `ds/2026-11-23-harden`, from `update`. Features built from the plans in
[`docs/superpowers/plans/`](../superpowers/plans/2026-11-26-README.md), then changed at the user's request
while they were reviewed. These pages describe what was **built**. Where it differs from a plan, the page says so.

| Feature | What a person gets | Page |
|---|---|---|
| Data export | A visible Export button on every list, with Excel, CSV and PDF, holding every row the filters match | [data-export.md](data-export.md) |
| Inventory archiving | Archive a product (with a warning if it still has stock), find it under Archived, restore it | [inventory-archiving.md](inventory-archiving.md) |
| Customer contacts | Several named contacts per business customer, and other contacts (spouse, driver) for an individual, each with WhatsApp | [business-contacts.md](business-contacts.md) |
| Multi-location managers | A user can be given several locations, and switch between them or see "All my locations" | [multi-location-managers.md](multi-location-managers.md) |
| Reports | Analytics → Reports: 9 ready-made reports, custom reports you build, save, edit and export, and Ask (Explore moved here) | [reports.md](reports.md) |
| Partner suppliers (3 Dec) | Suppliers who stock our shelves and are paid monthly for what sold, less our commission: onboarding, partner stock, a credit rule, monthly statements | [partner-suppliers.md](partner-suppliers.md) |
| Supplier profiles (3 Dec) | Suppliers complete their own profile, bank details included, on first portal sign-in and edit it later; a bank change applies straight away and is emailed to them | [supplier-profiles.md](supplier-profiles.md) |
| Products suppliers offer (15 Dec) | Suppliers load products they want to supply; staff accept, reject or request changes. A partner's commission rate is agreed per product before it goes live | [supplier-products.md](supplier-products.md) |
| Supplier portal (3 Dec) | A login for every supplier at `/portal`: deliveries, products and price comparison, performance, issues, and statements for partners. Never our customers or profit | [supplier-portal.md](supplier-portal.md) |

## What changed for people using the app

- **Every list can be exported.** Customers, Sales, Credits, Suppliers, Stock, Stock movements, Stock requests,
  Engagement, POS transactions, Kitchen jobs, Audit trail and Settings → Users have an **Export** button in their
  filter bar. It offers Excel, CSV and PDF and exports every row the current filters match (up to 10,000).
- **Inventory → Stock** has a status filter (Active, Archived, Active and archived). A product's drawer has
  **Archive** and, once archived, **Restore**.
- **Business customers** have a Contacts list in their form and profile, instead of one name and phone.
  **Individuals** can add Other contacts, such as a spouse or a driver.
- **Settings → Users** can give a user several locations. That user's location switcher lists them, plus
  "All my locations".
- **Suppliers can be partners** (3 Dec): a partner's products are received without cost, can only go on credit where
  the partner agreed, and roll up into monthly statements staff pay. Stock value counts only stock we own, with
  partner stock shown beside it at shelf price.
- **Suppliers have a portal** (3 Dec) at `/portal`, with its own sign-in. Staff invite a supplier's people from the
  supplier's **Details → Portal access** and can remove them; issues gain a **Note for the supplier**, the only issue
  text a supplier sees. Suppliers see their deliveries, products (stock left, and how their price compares with
  the lowest other supplier, named), performance and issues; partners also see their monthly statements. Pay-up-front suppliers
  never see sales values, and no supplier sees customers, profit, costs, staff or other suppliers.
- **Suppliers complete their own profile** (3 Dec): on first portal sign-in, before anything else, with business,
  main contact and bank details, and they can edit it later from **My profile**. A bank change applies straight away,
  is emailed to the supplier and everyone with portal access, raises a staff notification and is kept in a history.
  Staff see the bank details (masked until shown), a **Profile incomplete** badge, and **Pay into** on Record
  payment.
- **Suppliers offer products** (15 Dec) from **Products → Add product** in their portal. Staff answer in **Suppliers →
  Product reviews**: accept (which creates the product, with no stock), reject with a reason, or request changes, with a
  suggested commission rate for partners. The supplier edits and sends it back. Every answer is emailed.
- **Analytics → Reports** is new, and **Analytics → Explore is gone**: its Ask is now a view of Reports, its
  Build a chart became the report builder (New report), and What if was removed.

## For the backend team

The Nest API is not in this repo. Every feature works in mock mode against `lib/mock-api/handler.ts`, but the
real API needs these changes. Each page has the full contract.

| Feature | Backend work |
|---|---|
| Data export | None. Exports page through the existing list endpoints in the browser. |
| Inventory archiving | `PATCH inventory/:id/archive` and `/restore`, `?status=` on `GET inventory`, 409 on stock changes to an archived product, `archive_sku` permission |
| Customer contacts | `contacts` on every customer, business or individual, and `business_address` (list rows too), validation, search by contact |
| Multi-location managers | `hub_ids` on users, `hubs` on `GET users`, `visible_hub_ids` scoping on every list and metric |
| Products suppliers offer | `portal/product-proposals` and `product-proposals` with their decisions, versions on every save, the product created on acceptance, decision and rate change emails, one notification, one permission |
| Supplier profiles | `registration_number`, `tin`, `bank`, `bank_history`, `profile_completed_at` on suppliers; `GET/PUT portal/profile`; `profileComplete` on `portal/me`; the bank change email and notification; one permission |
| Supplier portal | Portal users and invites, a separate portal session, `portal/*` calls built from allow-lists, `supplier_note` on issues, one permission |
| Partner suppliers | `terms` on suppliers, partner fields on products (commission is per product), `CONSIGNMENT_IN`/`CONSIGNMENT_RETURN` movements, payout on sale lines, the credit rule, statements and payments, two permissions |
| Reports | `GET analytics/reports/:key` for 9 reports, saved reports (`GET`, `POST`, `PUT`, `DELETE`) with `measures`, new Explore measure keys, `insights/explore/field-values`. The `insights/simulate/*` endpoints are no longer called. |

## Trying it locally

```bash
npm run dev
```

Open http://localhost:3000 (or run `npm run dev -- -p 3456`, the port the in-app preview uses). With no
`NEXT_PUBLIC_API_URL` it uses mock mode: sign in with any email and password.

- An email starting `multi@` signs in as **Kunle Oyewole**, a Hub Manager of Ife Hub, Modakeke RSP and Nasarawa Hub,
  to try multi-location scoping.
- Any other email signs in as the Company Admin.
- **Supplier portal:** open http://localhost:3000/portal/login (any password).
  - An email starting `partner@` signs in as **Adeola Bankole at Ade Farms**, a partner (Statements included).
  - An email starting `supplier@` signs in as **Chuka Obi at Atlantic Cold Stores**, paid up front (no sales values,
    no Statements).
  - Invites made in Sales OS show their link on screen, since mock mode sends no email. Mama Tee Snacks has an
    expired invite, to see that state.
- Mock data, saved reports included, resets on a full page reload. Offered products are the exception: they last the day,
  so a portal tab and a Sales OS tab on the same address share them.

## Checks

```bash
npm test
```

```bash
node scripts/check.mjs
```

`npm test` runs `node --test` over `lib/**/*.test.ts` (364 tests at the time of writing). The rules of each feature
live in pure `lib/` modules so they can be tested; screens are checked in the browser at 390 and 1280 px in both
themes. `node scripts/check.mjs` is the design-system check and must exit 0.
