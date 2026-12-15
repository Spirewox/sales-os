# Supplier profiles and bank details Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Suppliers complete their profile, bank details included, on first portal sign-in and edit it afterwards.
Bank changes apply straight away and send an email. Staff see and edit bank details, with a history and a payment
warning when details are missing.

**Architecture:**
- **Rules:** one pure, tested module, `lib/supplier-profile.ts`, holding required fields, validation, the bank list,
  masking and the bank-change email.
- **Mock mode:** stores the profile on the supplier, records the bank history, writes a staff notification, and keeps
  an outbox of sent emails.
- **Portal:** gates the signed-in layout on `profileComplete`, and adds **My profile**.
- **Sales OS:** adds bank details to the supplier form and Details tab, plus a Profile incomplete mark and the account
  on Record payment.

**Tech Stack:** Next.js 16, React 19, TanStack Query, Tailwind v4, the `@/components/app` kit, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-03-supplier-profiles-design.md`.

## Global Constraints

- **Required fields:** business name, address, contact name, phone, email, bank, account number (exactly 10 digits),
  account name. CAC registration number, TIN and business type are optional.
- **The portal profile** holds only the profile fields. Rating, notes, payment terms, terms and commission never reach
  the portal (added to `PORTAL_FORBIDDEN_KEYS`: `rating`, `notes`, `total_spend`, `payment_terms`).
- **A bank change** applies straight away. It emails the supplier's email and every active portal user, showing the
  last 4 digits only, and adds a Sales OS notification (`supplier.bank_changed`, link `/suppliers?supplier=<id>`) and a
  history entry `{ changed_at, changed_by, by_kind: 'supplier' | 'staff', bank_name, old_last4, new_last4 }`.
- **Email text, fixed:** subject "Your bank details at Fudfarmer were changed". Body lines: "Your bank details were
  changed on <date> by <name>.", "Old account: <bank> •••• <old last 4>", "New account: <bank> •••• <new last 4>",
  "If this wasn't you, contact Fudfarmer straight away."
- **Permission:** `suppliers.edit_bank` (`edit_supplier_bank`), Company Admin by default.
- **UI:** kit components, sentence case, no em-dashes; check at 390 and 1280 px in both themes. `npm test` and
  `node scripts/check.mjs` stay green.

## Review Focus

1. Account number with spaces or dashes ("0123 456 789"): normalised to 10 digits, not refused. Test in Task 1.
2. Saving a profile without changing the bank sends no email and adds no history. Test in Task 2.
3. A supplier editing through the portal can't set staff-only fields (rating, notes, terms, commission) by adding them
   to the request. Test in Task 2.
4. The portal profile response leaks nothing in `PORTAL_FORBIDDEN_KEYS`. Test in Task 2 (the existing leak sweep
   extended to `portal/profile`).
5. A supplier who signed in before profiles existed (existing suppliers with no bank) is gated too. Test in Task 2
   (`profileComplete` false for the seeded Atlantic Cold Stores).

---

### Task 1: The profile rules

**Files:** Create `lib/supplier-profile.ts`, `lib/supplier-profile.test.ts`.

**Produces:**
- `NIGERIAN_BANKS: readonly string[]`.
- `type SupplierProfile = { businessName; businessType?; address; registrationNumber?; tin?; contactPerson; phone; email; bankName; accountNumber; accountName }`.
- `normaliseAccountNumber(s): string` (digits only).
- `profileErrors(p: Partial<SupplierProfile>): Partial<Record<keyof SupplierProfile, string>>`, with messages:
  - `'Enter the business name.'`
  - `'Enter the business address.'`
  - `'Enter the contact name.'`
  - `'Enter a phone number.'`
  - `'Enter a valid email.'`
  - `'Choose the bank.'`
  - `'Account numbers have 10 digits.'`
  - `'Enter the account name.'`
- `profileComplete(p)`: no errors.
- `maskAccount(n)`: `'•••• 6789'`.
- `bankChanged(old, next)`: bank name or account number differ.
- `bankChangeEmail({ supplierName, to, oldBank, newBank, byName, at })`: `{ to, subject, lines }` per the Global
  Constraints.

**Steps:** tests first (each message, normalising "0123 456-789", masking, `bankChanged` ignoring the account name
alone, the email text), see them fail, implement, see them pass, commit "Add supplier profile rules".

### Task 2: Mock API

**Files:**
- Modify:
  - `types/api.ts`: `ApiSupplier` gains `registration_number?`, `tin?`, `bank?`, `bank_history?`, `profile_completed_at?`
  - `lib/portal.ts`: forbidden keys
  - `lib/portal-types.ts`: `PortalMe.supplier.profileComplete`, `PortalProfile`
  - `lib/mock-api/portal.ts`: `portalProfile`, `savePortalProfile`, `portalMe` with `profileComplete`
  - `lib/mock-api/partners.ts`: `saveSupplier` handles bank fields with history and email
  - `lib/mock-api/data.ts`: Ade Farms complete with bank; Atlantic Cold Stores without; `sentEmails` outbox
  - `lib/mock-api/handler.ts`: `GET/PUT portal/profile`, `GET suppliers/:id/emails` (mock only, to see the outbox)
- Test: `lib/mock-api/portal.test.ts`

**Steps:**
- Tests first:
  - Ade Farms' `profileComplete` is true and Atlantic Cold Stores' false
  - saving a complete profile sets `profile_completed_at`
  - a bank change adds one history entry, one notification and one email to every active portal user and the supplier
    email
  - saving without a bank change adds none
  - `rating` or `commission_pct` sent through the portal is ignored
  - `portalProfile` passes `findForbiddenKeys`
  - a staff `PATCH` that changes the bank records `by_kind: 'staff'`
- Implement, run `npm test`, commit "Serve supplier profiles in mock mode".

### Task 3: Portal

**Files:**
- Create:
  - `app/portal/(app)/profile/page.tsx`: My profile
  - `app/portal/(app)/profile-form.tsx`: shared by the setup gate and My profile
- Modify:
  - `app/portal/(app)/layout.tsx`: gate
  - `components/portal/portal-header.tsx`: My profile link
  - `hooks/use-portal.ts`: `usePortalProfile`, `useSavePortalProfile`

**Behaviour:**
- **Incomplete profile:** the layout renders only "Complete your profile" (the form in setup mode, with Save and
  continue) under the header, whatever page was asked for.
- **My profile:** the same form, with Save changes and an `UnsavedBar`-style dirty guard if that is simple, else the
  FormSheet pattern.
- **Bank fields:** a bank picker (`FilterSelect`); account number with a digits-only `inputMode="numeric"`; account
  name.
- **When the bank changes,** the confirm step says "We'll email <emails> to confirm the change."

**Steps:** `npm test`, `node scripts/check.mjs`. In the browser:
- sign in as `supplier@`: the gate shows; save; the portal opens
- edit the bank: the toast names who was emailed
- as `partner@`: no gate

Commit "Ask suppliers to complete their profile".

### Task 4: Sales OS

**Files:**
- Modify:
  - `app/(app)/suppliers/supplier-form.tsx`: a Bank details section, editable with `suppliers.edit_bank`, plus
    registration and TIN
  - `supplier-details-tab.tsx`: Profile (status, registration, TIN) and Bank details (masked by default with a Show
    button, history list)
  - `supplier-columns.tsx`: "Profile incomplete" badge
  - `statement-payment-form.tsx`: Pay into (bank, account number, account name), and a warning when none
  - `lib/permissions.ts`
  - `lib/api-mappers.ts` and `types.ts`: Supplier fields
  - `supplier-utils.ts`: payload

**Steps:**
- Tests first: a payload test in `lib/supplier-profile.test.ts` for `supplierBankBody(form, canEditBank)` (empty
  without permission)
- implement
- `npm test`, `node scripts/check.mjs`
- browser: edit the bank in Sales OS, see the history entry and the notification, and Record payment showing the
  account

Commit "Show and edit supplier bank details".

### Task 5: Docs and final checks

**Steps:**
- Create `docs/features/supplier-profiles.md`.
- Update `docs/features/README.md`, `README.md`, the portal page and the plan index.
- Run `npm test`, `node scripts/check.mjs`, `npx tsc --noEmit` and eslint on changed files.
- Commit "Document supplier profiles".
