# Supplier portal

Every supplier, partner or pay up front, can be given a login to a portal at `/portal`. It shows their
deliveries, products (stock left and how their price compares), performance and issues. Partners also see their
monthly statements. Nobody in the portal ever sees our customers, profit, costs or staff, or another supplier's
data; the only other supplier shown is the name of whoever gives the lowest price on a product. Suppliers can change two
things: their own profile ([supplier-profiles.md](supplier-profiles.md)) and the products they offer us
([supplier-products.md](supplier-products.md), 15 Dec).

Design: [2026-12-03-supplier-partners-design.md](../superpowers/specs/2026-12-03-supplier-partners-design.md), stage 2.
Plan: [2026-12-03-supplier-portal.md](../superpowers/plans/2026-12-03-supplier-portal.md). Stage 1 is
[partner-suppliers.md](partner-suppliers.md).

## What staff see

- **Supplier drawer → Details → Portal access** (with *Give suppliers portal access*):
  - each of the supplier's people, with their status: Invited (and when the link expires), Invite expired, Active,
    Removed; and when they last signed in
  - **Invite to portal**, with name and email; the email holds a link that works for 7 days
  - ⋯ → **Resend invite** (pending invites only) or **Remove access**, which confirms with "Remove Ade's portal
    access? They are signed out and can no longer see Ade Farms's portal."
  - an email that already has access is refused: "This person already has access."
  - in mock mode the invite link is shown with **Copy link**, because emails aren't sent
- **Issues:**
  - logging or resolving an issue has an optional **Note for the supplier**: "The only text the supplier sees in their
    portal; the description stays internal"
  - the issue shows it as "For the supplier: …"

## What a supplier sees

New suppliers first complete their profile, bank details included, before the portal opens; see
[supplier-profiles.md](supplier-profiles.md).

- **Sign in** at `/portal/login`, with email and password. Forgot password and reset password follow the same pattern
  as Sales OS. The side panel describes the portal, not Sales OS.
- **Accept invite** at `/portal/accept-invite?token=…`: "Set a password". An expired, used or removed link says so,
  with no form ("This link has expired. Ask Fudfarmer to send a new one.").
- **The portal:**
  - a header with the supplier's name, "Supplier portal · <person>" and **Sign out**, and none of the Sales OS
    navigation
  - the period (Overview, Deliveries, Performance) follows the shared presets
- **Overview:**
  - partners: Units sold, Sales value at shelf price, You earn (paid monthly), Stock left, and a chart of sales value
    by month
  - pay up front: Units sold, Stock left, Deliveries (with what we paid), and a chart of units by month
- **Deliveries:** every delivery in the period, with the price we paid (pay up front) or the shelf price (partner),
  location, expiry and stock returned to them with its reason. Export.
- **Products:**
  - **Products you've offered** and **Add product**, at the top; see [supplier-products.md](supplier-products.md)
  - stock left, low stock, sell-through and last sold for each product; for partners, each product's shelf price and
    commission rate, since the rate is agreed per product
  - **your price** (what we pay them per unit) against the lowest price another supplier gives us for the same
    product, laid out in the Your price column as:
    - the price, with a **Lower**, **Same** or **Higher** badge beside it
    - under it, the lowest price and who gives it, for example "Lowest ₦40,200 from Obasanjo Farms"
    - or, when no other supplier sells it, "No other supplier" under the price (no badge)
  - the other supplier's name is plain text: nothing links to their profile, and their id never appears. Changed 3 Dec
    at the user's request; until then they were unnamed.
  - a product we also buy elsewhere is marked "estimated, shared with other suppliers"
  - **Export**, with Your price, Lowest other price, **Lowest price from** (the supplier's name) and Compared
- **Performance:** units sold, sales, sales per month, sell-through, last sold, best seller, a monthly trend and a
  per-product table. Only partners see sales value. Export.
- **Issues:** the date, type, severity, product, status and the note written for them ("No note from Fudfarmer yet."
  when none).
- **Statements** (partners only): the monthly statements from stage 1, read-only. "Owed to you", "Paid" (dates and
  references), "Still to pay", and the lines (sales value and what they earn; losses and adjustments labelled).
  Export.

## Rules

`lib/portal.ts` (tested):

- **Never in a portal response** (`PORTAL_FORBIDDEN_KEYS`, checked at any depth by `findForbiddenKeys`): customer
  fields, `amount` (the price charged), `discount`, `cost`, `unit_cost`, `avg_unit_cost`, `profit`, `margin`, staff
  fields (`agent`, `reported_by`, `resolved_by`, `recordedBy`) and internal issue text (`description`,
  `resolution_note`). Statement payments therefore say `paid`, not `amount`.
- **Pay up front: no sales money** (`UPFRONT_FORBIDDEN_KEYS`: `salesValue`, `revenue`, `earned`, `shelfPrice`). They
  know what we paid them, so a sales value would show our profit.
- **Price comparison** (`priceComparison`, `cheapestOther`): within ₦1 counts as Same. The cheapest other supplier is
  named (the first of equal prices). A partner's price is shelf price × (1 − commission), compared with the latest
  purchase prices of the product set in *Compare with*.
- **One row per SKU:** a product held at several locations is one row, with its stock by location. A supplier's
  products are the SKUs they delivered, with every location's record of them.
- **Shared products** (`deliveryShare`, `splitByShare`): units sold, sales count and stock left are the supplier's
  share of all units delivered of that SKU, at every location. The price comparison uses every supplier's latest price
  for the SKU, at any location.
- **Invites** (`inviteState`, `inviteError`, `INVITE_DAYS` = 7):
  - valid, expired, used or removed
  - a removed person, or anyone at a deactivated supplier, is signed out (`portal/me` 401) and can't sign in
- **Signed out on 401:** any `portal/*` call answering 401 signs the person out of that tab, which goes to the
  portal's sign-in (`portalSessionEnded`). The session is also checked again when the tab regains focus.
- **Staff-only text stays in Sales OS:** statement lines drop the till credit-consent flag, and a loss line reads
  "Lost in our care" instead of the staff's reason.
- **Session:** the portal's session is its own. In mock mode it lives under `fudfarmer_portal_session`
  (`lib/portal-session.ts`), apart from the staff session. Signing in or out of one leaves the other alone.

## Backend contract

| Call | Shape and behaviour |
|------|---------------------|
| `ApiPortalUser` | `{ _id, name, email, supplier_id, status: 'invited' \| 'active' \| 'removed', invited_at, used_at?, last_sign_in_at? }` |
| `GET suppliers/:id/portal-users` | `{ data: ApiPortalUser[] }`. Needs `manage_supplier_portal`. |
| `POST suppliers/:id/portal-users` | `{ name, email }` → the user. Emails an invite link valid 7 days. 400 "Enter their name." / "Enter a valid email." / "This person already has access." |
| `POST suppliers/:id/portal-users/:userId/resend` | A fresh 7-day link that voids the old one; 400 unless the invite is pending. |
| `DELETE suppliers/:id/portal-users/:userId` | Status `removed`; ends every session of that person. Both calls check the person belongs to `:id`. |
| Invite tokens | Random and single use (the mock's `inv_<id>` is for demos only). A removed person can be invited again; sign-in uses their record that isn't removed. Accepting an invite at a deactivated supplier is refused: "This supplier no longer has portal access. Ask Fudfarmer." |
| `ApiSupplierIssue.supplier_note` | Optional on `POST` and `PATCH suppliers/:id/issues`; the only issue text the portal returns. |
| `POST portal/auth/login` | `{ identifier, password }`. Sets the portal's own httpOnly cookie, never valid for staff endpoints. 401 "That email has no portal access." for an unknown or removed person or an inactive supplier. |
| `GET portal/auth/invite?token=` | `{ state: 'valid' \| 'expired' \| 'used' \| 'removed', name, supplier }`, for the accept page; 404 for an unknown token. |
| `POST portal/auth/accept-invite` | `{ token, password }` (8 characters or more). Signs in. 400 with the expired, used, removed or short-password message. |
| `POST portal/auth/forgot-password`, `reset-password`, `logout` | As for staff, for portal users. |
| `GET portal/me` | `{ user: { id, name, email }, supplier: { id, name, terms, profileComplete } }`; 401 once removed or the supplier is inactive. |
| `GET portal/overview?date_from=&date_to=` | `PortalOverview` (`lib/portal-types.ts`). Partners also get `salesValue` and `earned`. |
| `GET portal/deliveries?date_from=&date_to=` | `PortalDelivery[]`: purchases (pay up front, at the price we paid) or partner stock received and returned (at shelf price). |
| `GET portal/products` | `PortalProduct[]`, with `comparison` (`own`, `lowestOther`, `lowestSupplier` name, `position`), `estimated`, and for partners `commissionPct` and `shelfPrice`. Products accepted from an offer appear after their first delivery. |
| `GET portal/performance?date_from=&date_to=` | `PortalPerformance`; `salesValue` only for partners. |
| `GET portal/issues` | `PortalIssue[]`, where `note` is `supplier_note`. |
| `GET portal/statements`, `portal/statements/:yyyy-mm` | Partners only (404 otherwise). The stage 1 statement in Lagos days, with `saleId` replaced by a short reference (`S-` and the last 5 characters), no `flag`, loss notes as "Lost in our care", and payments as `{ id, paid, paidOn, reference, note? }`. |
| Every `portal/*` data call | Scoped to the session's supplier and built from an allow-list. Nothing in `PORTAL_FORBIDDEN_KEYS` may appear, nor (for pay up front) `UPFRONT_FORBIDDEN_KEYS`. Another supplier appears only as `comparison.lowestSupplier` on `portal/products`: their name, never their id. |
| Permission | `suppliers.manage_portal` (`manage_supplier_portal`), Company Admin by default. |

## Mock mode

Sign in at `/portal/login` with any password:

- an email starting `partner@` signs in as **Adeola Bankole at Ade Farms** (partner)
- `supplier@` signs in as **Chuka Obi at Atlantic Cold Stores** (pay up front)

Mama Tee Snacks has an expired invite. Hake Fish is bought from Atlantic Cold Stores and Obasanjo Farms, so it shows
as estimated. Two issues carry notes for the supplier. Invites, removals and issue notes last until a full reload.

## Files

- Rules: `lib/portal.ts` and `lib/portal-types.ts`.
- Session: `lib/portal-session.ts`.
- Mock mode: `lib/mock-api/portal.ts` (and its leak test), `lib/mock-api/data.ts`, `lib/mock-api/handler.ts`.
- Portal screens: `app/portal/`, namely `layout.tsx`, the `(auth)` pages, and in `(app)` the `layout.tsx`, `page.tsx`
  and the `*-section.tsx` files.
- Shared parts: `contexts/portal-auth-context.tsx`, `hooks/use-portal.ts`, `components/portal/portal-header.tsx`,
  and the `variant` prop on `components/auth/auth-shell.tsx`.
- Staff screens: `app/(app)/suppliers/supplier-portal-access.tsx`, `portal-invite-form.tsx`, `supplier-details-tab.tsx`,
  `issue-form.tsx` and `supplier-issues-tab.tsx`.
- Exports: `lib/exports/portal.ts`.
