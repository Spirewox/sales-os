# Products suppliers offer

Suppliers, partner or pay up front, load the products they want to supply in their portal. Staff review each one in
Sales OS and **accept** it, **reject** it, or **request changes** so the supplier edits it and sends it back. A product
reaches stock, sales and reports only once it is accepted.

For partners, the **commission rate is per product supplied**. The partner proposes it, staff can suggest another, and
nothing goes live until both sides have agreed the same rate.

Design: [2026-12-15-supplier-product-proposals-design.md](../superpowers/specs/2026-12-15-supplier-product-proposals-design.md).
Plan: [2026-12-15-supplier-product-proposals.md](../superpowers/plans/2026-12-15-supplier-product-proposals.md).
Built on [supplier-portal.md](supplier-portal.md) and [partner-suppliers.md](partner-suppliers.md).

## What a supplier sees

Portal → **Products**:

- **Products you've offered**, above the products already at Fudfarmer: each with its price, commission rate (partners)
  and status. It holds everything not yet accepted, and accepted products until their first delivery ("Awaiting first
  delivery"). The Products tab counts the ones sent back for changes.
- **Add product**:

  | Field | Who | Required |
  |---|---|---|
  | Product name, category, sold by | both | yes |
  | Carton weight (kg) | both, when sold by Cartons | yes |
  | Shelf price | partners | yes |
  | Shelf price per kg | partners, when sold by Cartons | yes |
  | Your price to Fudfarmer | pay up front | yes |
  | Commission rate (%) | partners | yes, 15 to 100 |
  | We agree to credit sales of this product | partners | off by default |
  | How much you can supply a month, note, photo | both | no |

  A partner sees the split as they type: "At ₦10,000 and 18%, you earn ₦8,200 and Fudfarmer keeps ₦1,800."
- **An offer** opens with its details and full history. What they can do depends on its status:

  | Status | What it means | They can |
  |---|---|---|
  | Waiting for review | Staff have it | **Edit product**, **Withdraw** |
  | Changes requested | Staff asked for something, shown at the top | **Use 20% and resubmit** (when a rate was suggested), **Edit and resubmit**, **Withdraw** |
  | Accepted | It will be stocked | Nothing more; it stays until the first delivery |
  | Rejected | The reason is shown | Offer it again as a new product |

- **Products at Fudfarmer** shows partners the shelf price and commission rate of each product, with what they earn per
  unit as *Your price*.

## What staff see

- **Suppliers → Product reviews**, with the number waiting:
  - opens on *Waiting for review*, longest wait first, with filters for status and supplier
  - columns: product, supplier and kind, price, commission rate, sent, status ("Sent back to you" when a supplier has
    answered a change request)
- **A product's review** shows the price, commission rate, what the partner earns and what we keep, every detail, what
  changed since the last review, the commission rates on the partner's other products, and the history. With *Review
  supplier products*, while it is waiting:
  - **Accept**:
    - as a new product: location (required), name, category, minimum stock, photo and, for partners, Compare with. For
      pay up front, also our selling price, with the markup shown.
    - as one **we already sell** (pay up front only), so later purchases are recorded against it
    - the supplier's price, unit, commission rate and credit choice are shown but can't be changed here
  - **Request changes**: a note (required) and, for partners, a suggested commission rate
  - ⋯ → **Reject product**: a reason (required), then a confirm, since it is final
- **An alert** for each new product and each one sent back, linking to its review.
- **Supplier drawer → Products**: products offered and not yet accepted, for both kinds. For a partner, every product
  with its shelf price, commission rate, what they earn, deliveries, quantity received and share sold, including products
  with no stock yet. Archived products stay while they have deliveries, and anything bought from them before they became
  a partner is listed below.
- **Inventory**: the Margin column says "commission" under a partner product's figure, and Create and Edit SKU say
  **Commission rate**. Changing the rate of a live product says the partner is told before it is saved.

Every decision, and every change to a live product's commission rate, is emailed to the supplier's email and everyone
with portal access.

## Rules

`lib/product-proposals.ts` (tested):

- **Statuses:** waiting → accepted, rejected, changes or withdrawn. Changes → waiting (resubmitted) or withdrawn.
  Accepted, rejected and withdrawn are final.
- **Versions:** every supplier save raises `version`, and every decision names the version it was made on. A decision on
  an older one is refused: "Ade Farms changed this product since you opened it. Check the new details." A supplier's save
  that crosses with a change request is refused too: "Fudfarmer asked for changes while you were editing. Read their note
  first."
- **After a clash, nothing typed is lost:** the supplier's edit form and the staff change request stay open, show what
  changed (or the new note), and can then be saved. Accept and reject close, so the new details are reviewed first; any
  other failure, such as a photo that didn't upload, keeps the form as it was.
- **One open offer per name** for each supplier (case and spacing ignored): "You've already offered this product."
- **Commission rate:** 15 to 100, per product, partners only. Staff suggest, never set, while accepting.
- **The supplier's kind changed** since they sent it: it can't be accepted, and staff request changes. The one-click
  rate answer is refused, because the old price meant something else; they edit the product and give a new price. A deactivated
  supplier's offers can't be accepted.
- **First delivery:** a purchase or partner receipt of the product on or after the day it was accepted moves it from the
  offers list to the stocked list, so a product is in one list at a time. A product we already sell that the supplier
  supplied before stays in both until then.
- **Never shown to the supplier** (`toPortalProposal`, an allow-list): who reviewed it ("Fudfarmer" instead), our selling
  price, the product it was matched to, other partners' rates. Pay up front suppliers never get a commission rate.
- **Past sales keep their rate.** A new rate applies to sales from then on.

## Backend contract

Shapes are in `lib/product-proposals.ts`. Responses are wrapped as `{ message, data }`, like the rest of the API.

| Call | Shape and behaviour |
|------|---------------------|
| `GET portal/product-proposals` | `PortalProposal[]`, newest first: no withdrawn ones, and accepted ones only while `awaitingDelivery`. `termsChanged: true` on an open offer whose supplier has since switched kind. |
| `POST portal/product-proposals` | `ProposalDetails` → the proposal, `waiting`, version 1. 400 `{ message, errors }` per field. Fields that don't belong to the supplier's kind or unit are dropped. `imageUploadToken` replaces `imageUrl` for an uploaded photo. Raises the staff alert. |
| `PUT portal/product-proposals/:id` | `{ version, status, details }`, where `status` is the one the supplier had on screen. Saves a new version; when it was `changes` it goes back to `waiting`, with a new `sentAt` and a new alert. 409 with the messages above. |
| `POST portal/product-proposals/:id/accept-rate` | `{ version }`. Sets the commission rate to the suggested one and resubmits. 409 when there is none, or when the offer was sent before they became a partner. |
| `POST portal/product-proposals/:id/withdraw` | `{ version }` → `{ id }`. |
| `POST portal/product-image-uploads` | Upload a photo, as `inventory/product-image-uploads`, for a portal session. |
| `GET product-proposals?status=&supplier_id=` | `StaffProposal[]`, oldest `sentAt` first: each with `supplierTerms` and `supplierActive` as they are now, whatever the location or other filters on the Suppliers list. Any staff member who can see suppliers. |
| `POST product-proposals/:id/accept` | `{ version, hubId, name?, category?, minStock?, compareWithSku?, imageUrl?, imageUploadToken?, sellingPrice?, sellingKgPrice? }` creates the product with no stock, in one transaction with the status change. Or `{ version, existingProductId }` links an owned product (pay up front only). `imageUrl: null` drops the supplier's photo; leaving it out keeps it. **Any price, rate, unit or credit field for a partner is ignored: they come from the proposal.** |
| `POST product-proposals/:id/request-changes` | `{ version, note, suggestedCommission? }`. |
| `POST product-proposals/:id/reject` | `{ version, reason }`. |
| The three decisions | Need `review_supplier_products` (403 otherwise), which also covers creating the product. 409 when stale or already decided. Each emails the supplier's email and everyone with portal access. |
| `PATCH inventory/:id` with a new `commission_pct` on a partner product | Emails the partner the old and new rates. No email when it is unchanged. Sale lines keep the rate they were sold at. |
| `GET portal/products` | Adds `shelfPrice` for partners, and leaves out products still awaiting their first delivery. `shelfPrice` stays in `UPFRONT_FORBIDDEN_KEYS`. |
| Staff notification `supplier.product_offered` | Link `/suppliers?tab=reviews&proposal=<id>`. Sent to everyone with `review_supplier_products`. |
| Permission | `suppliers.review_products` (`review_supplier_products`), Company Admin by default. |

## Mock mode

Sample offers:

| Product | Supplier | Status |
|---|---|---|
| Smoked Prawns, 16% | Ade Farms (partner) | Waiting |
| Dried Crayfish, 15%, with 20% suggested | Ade Farms | Changes requested |
| Peanut Burger, now 20% | Mama Tee Snacks (partner) | Sent back, waiting |
| Croaker Fish, by the carton | Atlantic Cold Stores (pay up front) | Waiting |
| Mussels | Atlantic Cold Stores | Rejected |

To try both sides, open Sales OS and the portal in two tabs **on the same address**. Offers, the products they create,
partner commission rates and their alerts are kept in the browser for the day (`lib/mock-api/shared-store.ts`), so each
tab sees the other's changes after it refreshes; everything else still resets on a full reload. They start fresh each
Lagos day; to reset sooner, clear `mock-product-offers` from local storage. A photo chosen from the computer is kept as a
small copy, since there is no file store. No email is sent; see `GET suppliers/:id/emails` (mock only).

## Files

- Rules: `lib/product-proposals.ts`.
- Mock mode: `lib/mock-api/proposals.ts`, `shared-store.ts`, `data.ts` and `handler.ts`.
- Shared parts: `components/product-proposal-parts.tsx` and `components/product-image-editor.tsx`.
- Portal: `app/portal/(app)/offers-section.tsx`, `offer-drawer.tsx`, `offer-form.tsx`, `products-section.tsx`, and
  `hooks/use-portal.ts`.
- Staff: `app/(app)/suppliers/product-reviews.tsx`, `proposal-drawer.tsx`, `proposal-accept-form.tsx`,
  `proposal-answer-form.tsx`, `partner-products-tab.tsx`, `supplier-offers.tsx`, and `hooks/use-proposals.ts`.
