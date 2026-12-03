# Supplier profiles and bank details: design

Date: 3 Dec 2026. Branch `ds/2026-11-23-harden`. Status: approved 3 Dec 2026 ("looks right, lets build"). Builds on
[supplier partners and the portal](2026-12-03-supplier-partners-design.md). Lines marked **(call)** are mine and were
not individually confirmed.

## Why

Both kinds of supplier must complete their own profile, bank details included, when they are onboarded, and keep it
up to date themselves. Fudfarmer pays partners monthly and pays up-front suppliers on purchase, so it needs correct,
current bank details from each, entered by the supplier.

## Goals

1. Staff create the supplier (the generated profile) and invite their person, as today.
2. On first portal sign-in, the supplier sees only **Complete your profile** until the required fields are saved.
3. The supplier can edit their profile at any time from **My profile** in the portal. Changes apply straight away.
4. A bank change emails the supplier's email and every active portal user (what changed, when, by whom, last 4 digits
   only, "If this wasn't you, contact Fudfarmer"). Staff also get a Sales OS notification **(call)**. The old details
   are kept in a history.
5. Sales OS shows bank details on the supplier record. Staff can edit them, which sends the same email. A **Profile
   incomplete** mark appears in the Suppliers list. **Record payment** shows the account to pay into and warns when
   there is none.

## Non-goals

- Staff approval of bank changes (the user chose "straight away, with an email").
- Verifying account names with a bank API (NIBSS name enquiry). The contract leaves room for it.
- Paying from the app.

## The profile

| Section | Field | Required |
|---|---|---|
| Business | Business name | yes |
| | Business type | no |
| | Address | yes |
| | CAC registration number | no |
| | TIN | no |
| Main contact | Name | yes |
| | Phone (WhatsApp) | yes |
| | Email | yes |
| Bank | Bank (Nigerian banks list) | yes |
| | Account number (10 digits, NUBAN) | yes |
| | Account name | yes |

The supplier may edit only these fields. Rating, notes, payment terms, partner terms and commission stay staff-only
and never reach the portal.

## Approaches

There is one sensible way: extend the existing supplier record and the stage 2 portal. One alternative was a separate
"supplier application" record that staff convert into a supplier. It doesn't fit, because the user wants staff to
create the supplier first and the supplier to complete it. Another was to keep bank details in a separate payments
service, which isn't in this repo. So:

- **Supplier record:**
  - `registration_number`, `tin`
  - `bank: { bank_name, account_number, account_name, updated_at, updated_by }`
  - `bank_history[]`
  - `profile_completed_at`
- **`portal/me`** gains `profileComplete`.
- **Profile calls:** `GET portal/profile` and `PUT portal/profile`, with the editable fields only.
- **Staff calls:** `PATCH suppliers/:id` accepts the same fields. Bank changes need a new permission,
  `suppliers.edit_bank` **(call)**.

## Builder's latitude

Layout within the kit, the bank list's exact contents (all Nigerian commercial, merchant and microfinance banks with
NUBAN), copy for empty and error states (sentence case, no em-dashes), and test cases.
