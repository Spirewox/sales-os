# Supplier product proposals Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Suppliers offer products in the portal; staff accept, reject or request changes; every partner product carries
a commission rate both sides agreed to before it goes live.

**Architecture:** A proposal is its own record with a status, a version and a history; a product is created only on
acceptance. One pure, tested module holds every rule (`lib/product-proposals.ts`). The mock keeps proposals in
`localStorage`, so a portal tab and a Sales OS tab on the same address see the same ones.

**Tech Stack:** Next.js 16, React 19, TanStack Query, Tailwind v4, the `@/components/app` kit, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-15-supplier-product-proposals-design.md`.

## Global Constraints

- **Commission rate:** per product, 15 to 100. Staff can suggest one, never set it while accepting. UI text for partners
  says "commission rate", never "margin".
- **Statuses:** `waiting`, `changes`, `accepted`, `rejected`, `withdrawn`, shown as Waiting for review, Changes
  requested, Accepted, Rejected, Withdrawn. The last three are final.
- **Versions:** every supplier save adds 1. Every write names the version it was made on; a mismatch is 409.
- **The portal never gets:** who reviewed it, our selling price, the product it was matched to, or (pay up front) any
  commission rate. Nothing in `PORTAL_FORBIDDEN_KEYS`.
- **Responses and bodies are camelCase**, like statements.
- **Permission:** `suppliers.review_products` (`review_supplier_products`), Company Admin by default.
- **Alert:** type `supplier.product_offered`, link `/suppliers?tab=reviews&proposal=<id>`.
- Kit components, sentence case, no em-dashes; check at 390 and 1280 px in both themes. `npm test` and
  `node scripts/check.mjs` stay green.

## Review Focus

1. Staff accept while the supplier is editing: refused, not silently accepted on old terms. Task 2.
2. A pay up front supplier's request carrying `commissionPct`, or a partner's missing it. Tasks 1 and 2.
3. A partner's accept can't carry a different price or rate, even if the request adds one. Task 2.
4. A supplier acting on another supplier's proposal id: 404. Task 2.
5. The supplier's type changed after sending: can't accept, can request changes, resubmitting uses the new type. Task 2.

---

### Task 1: The rules

**Files:** Create `lib/product-proposals.ts`, `lib/product-proposals.test.ts`.

**Produces:**
- `type ProposalStatus`, `type ProposalDetails = { name; category; unit; cartonWeight?; price; kgPrice?; commissionPct?; allowCredit?; monthlySupply?; imageUrl?; supplierNote? }`.
  `price` is per unit (per carton for Cartons): the shelf price (partner) or what they charge us (pay up front). `kgPrice` is partners' price per kg, for Cartons only.
- `type ProposalEvent`, `type ProductProposal` (staff), `type PortalProposal` (supplier).
- `cleanDetails(d, terms)`: trims, rounds money, drops fields that don't belong to the type or unit.
- `proposalErrors(d, terms)`: field → message.
- `commissionSplit(price, pct): { earns, keeps }`, adding up to the price exactly.
- `proposalChanges(before, after): { label, from, to }[]`.
- `duplicateOfferError(list, name, exceptId?)`, `changeRequestError({ note, suggestedCommission }, terms, current)`,
  `acceptError(terms, unit, form)`, `staleError(proposal, version)`.
- `PROPOSAL_STATUS_LABEL`, `proposalTone(status, side)`, `toPortalProposal(p, awaitingDelivery)`.
- `decisionEmail(...)`, `commissionChangeEmail(...)`.

- [ ] Write the tests, watch them fail, implement, watch them pass, commit.

### Task 2: Mock server

**Files:** Create `lib/mock-api/proposals.ts`, `lib/mock-api/proposals.test.ts`; modify `handler.ts`, `data.ts`, `portal.test.ts`, `lib/permissions.ts`.

**Produces:** `submitProposal`, `updateProposal`, `acceptSuggestedRate`, `withdrawProposal`, `acceptProposal`,
`requestProposalChanges`, `rejectProposal`, `portalProposals`, `staffProposals`, `recordCommissionChange`; sample
proposals; a `localStorage` store in `handler.ts`.

| Call | Who |
|---|---|
| `GET portal/product-proposals`, `POST` the same, `PUT portal/product-proposals/:id` | supplier |
| `POST portal/product-proposals/:id/accept-rate`, `/withdraw` | supplier |
| `GET product-proposals?status=&supplier_id=` | staff who can view suppliers |
| `POST product-proposals/:id/accept`, `/request-changes`, `/reject` | `review_supplier_products` |

- [ ] Write the tests (Review Focus 1 to 5, the leak sweep, emails, alerts), watch them fail, implement, commit.

### Task 3: Portal screens

**Files:** Create `app/portal/(app)/offers-list.tsx`, `offer-form.tsx`, `offer-drawer.tsx`; modify `products-section.tsx`, `hooks/use-portal.ts`, `components/product-image-editor.tsx`.

- [ ] Add product, edit, answer a change request, withdraw (with a confirm). `?offer=<id>` opens one. Commit.

### Task 4: Sales OS screens

**Files:** Create `app/(app)/suppliers/product-reviews.tsx`, `proposal-drawer.tsx`, `proposal-accept-form.tsx`, `proposal-decision-form.tsx`, `hooks/use-proposals.ts`; modify `suppliers/page.tsx`.

- [ ] Suppliers and Product reviews tabs; the queue; accept, match, request changes, reject. Commit.

### Task 5: The commission rate elsewhere

**Files:** Create `app/(app)/suppliers/partner-products-tab.tsx`; modify `supplier-drawer.tsx`, `supplier-products-tab.tsx`, `inventory/stock-tab.tsx`, `edit-sku-form.tsx`, `partner-product-fields.tsx`, `lib/portal-types.ts`, `lib/mock-api/portal.ts`, `lib/exports/portal.ts`.

- [ ] Partner product list with shelf price, commission rate and what they earn; the same in the portal; the Margin
  column's caption; the email when a live rate changes (test first). Commit.

### Task 6: Documentation and checks

- [ ] `docs/features/supplier-products.md`, links from the other feature pages, README and the plan index.
- [ ] `npm test`, `npx tsc --noEmit`, `node scripts/check.mjs`, browser check, one fresh reviewer, one fix pass.
