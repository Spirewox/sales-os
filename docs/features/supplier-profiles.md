# Supplier profiles and bank details

Every supplier, partner or pay up front, completes their own profile when onboarded, bank details included, and keeps
it up to date from the supplier portal. A bank change applies straight away and is emailed to the supplier.

Design: [2026-12-03-supplier-profiles-design.md](../superpowers/specs/2026-12-03-supplier-profiles-design.md). Plan:
[2026-12-03-supplier-profiles.md](../superpowers/plans/2026-12-03-supplier-profiles.md). Builds on
[supplier-portal.md](supplier-portal.md).

## Onboarding

1. **Staff create the supplier** in Sales OS (the generated profile) and invite their person from **Details → Portal
   access**.
2. **The supplier signs in.** Until the profile is complete, the portal shows only **Complete your profile**, whatever
   page was asked for. Details staff already entered are filled in.
3. **Save and continue** opens the portal. This applies to suppliers from before profiles existed too: their next
   sign-in asks for the missing details.

## The profile

| Section | Fields (\* required) |
|---|---|
| Business | Business name\*, business type, address\*, CAC registration number, TIN |
| Main contact | Name\*, phone (WhatsApp)\*, email\* |
| Bank | Bank\* (Nigerian banks list), account number\* (10 digits; spaces and dashes are removed), account name\* |

The supplier can edit only these fields. Rating, notes, payment terms, partner terms and commission stay staff-only
and never reach the portal.

## What a supplier sees

- **Complete your profile** on first sign-in, then **My profile** in the portal header, where any field can be edited.
- **Changes apply straight away.**
- **Changing the bank or account number** first asks: "Change your bank details? Fudfarmer will pay into <bank> ••••
  3210 from now on, instead of <bank> •••• 7890. We'll email <emails> to confirm the change."
- After saving, a toast names who was emailed.

## What staff see

- **Suppliers list:** a **Profile incomplete** badge on active suppliers that haven't completed theirs.
- **Supplier drawer → Details:**
  - **Profile** (Complete or Incomplete, CAC registration, TIN)
  - **Bank details**: the account number masked until **Show account number**, the account name, when it last changed
    and by whom, and a **Change history** of each change, with old and new last 4 digits and whether the supplier or
    staff made it
- **Edit supplier:** **Registration** (CAC number, TIN) and, with *Edit supplier bank details*, **Bank details**. A
  bank change made here is recorded and emailed the same way.
- **Record payment** (partner statements): **Pay into** shows the bank, the full account number and the account name,
  and when they last changed. With no bank details it warns: "<supplier> has no bank details yet. Ask them to complete
  their profile in the supplier portal before you pay."
- **Notification:** every bank change adds "<supplier> changed their bank details" to the Sales OS notifications,
  linking to the supplier.

## The bank change email

- **Sent to:** the supplier's email and everyone with active portal access.
- **Subject:** "Your bank details at Fudfarmer were changed".
- **Body:**
  - Your bank details were changed on 3 Dec 2026 by Adeola Bankole.
  - Old account: Access Bank •••• 4567
  - New account: Zenith Bank •••• 3210
  - If this wasn't you, contact Fudfarmer straight away.

Only the last 4 digits appear. Saving without changing the bank or account number sends nothing; changing the account
name alone doesn't count as a bank change.

## Rules

`lib/supplier-profile.ts` (tested):

- `profileErrors` and `profileComplete`: the required fields and their messages.
- `normaliseAccountNumber` (digits only) and `maskAccount` (`•••• 4567`).
- `bankChanged`: a different bank or account number.
- `bankChangeEmail`: the email above.
- `NIGERIAN_BANKS`.
- `supplierBankBody`: staff send bank details only with the permission.

## Backend contract

| Item | Shape and behaviour |
|------|---------------------|
| `ApiSupplier.registration_number`, `tin` | Optional strings. |
| `ApiSupplier.bank` | `{ bank_name, account_number, account_name, updated_at, updated_by }`. `account_number` is 10 digits. |
| `ApiSupplier.bank_history` | `{ changed_at, changed_by, by_kind: 'supplier' \| 'staff', bank_name, old_last4?, new_last4 }[]`. Append only. |
| `ApiSupplier.profile_completed_at` | Set the first time all required fields are present. |
| `GET portal/me` | `supplier.profileComplete: boolean`. |
| `GET portal/profile` | `{ businessName, businessType?, address, registrationNumber?, tin?, contactPerson, phone, email, bankName, accountNumber, accountName, alertEmails }`. Nothing staff-only (`rating`, `notes`, `total_spend`, `payment_terms` are in `PORTAL_FORBIDDEN_KEYS`). |
| `PUT portal/profile` | Body: `business_name`, `business_type?`, `address`, `registration_number?`, `tin?`, `contact_person`, `phone`, `email`, `bank { bank_name, account_number, account_name }`. Any other field is ignored. 400 `{ message, errors }` with the messages above. Returns the profile. |
| `PATCH suppliers/:id` (staff) | Also accepts `registration_number`, `tin` and `bank` (needs `edit_supplier_bank`). |
| Every bank change, from either side | Applies straight away; appends `bank_history`; sends the email to the supplier's email and every active portal user; raises the staff notification `supplier.bank_changed` (critical, link `/suppliers?supplier=<id>`). No email when the bank and account number are unchanged. |
| Permission | `suppliers.edit_bank` (`edit_supplier_bank`), Company Admin by default. |

## Mock mode

- **Ade Farms** has a complete profile (Access Bank •••• 4567).
- **The other suppliers have no bank details**, so `supplier@…` (Atlantic Cold Stores) is asked to complete theirs
  on sign-in.
- **No email is sent.** Emails are kept in an outbox, `GET suppliers/:id/emails` (mock only), and the toasts name who
  would have been emailed.
- Data resets on a full reload.

## Files

- Rules: `lib/supplier-profile.ts`.
- Mock mode: `lib/mock-api/supplier-profiles.ts`, `lib/mock-api/portal.ts` (`profileComplete`), `lib/mock-api/data.ts`,
  `lib/mock-api/handler.ts`.
- Portal: `app/portal/(app)/profile-form.tsx`, `profile-setup.tsx`, `profile/page.tsx` and `layout.tsx` (the gate),
  `components/portal/portal-header.tsx`, and `hooks/use-portal.ts`.
- Staff: `app/(app)/suppliers/supplier-form.tsx`, `supplier-details-tab.tsx`, `supplier-bank-details.tsx`,
  `supplier-columns.tsx` and `statement-payment-form.tsx`.
