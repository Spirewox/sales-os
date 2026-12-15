# Supplier product proposals: design

Date: 15 Dec 2026. Branch `ds/2026-11-23-harden`. Status: approved 15 Dec 2026 ("Looks right, build it"). Builds on
[supplier partners and the portal](2026-12-03-supplier-partners-design.md) and
[supplier profiles](2026-12-03-supplier-profiles-design.md). Lines marked **(call)** are mine and were not individually
confirmed.

## Why

What the user asked for:

> The vendors can load the product they intend to supply. After loading, we review the product and we accept or reject
> it, or contest it for them to edit the details.

And for partners: the **commission rate is per product supplied**.

Today only staff can create a product, and a supplier's products appear in the portal only after the first delivery.
With this, the price and terms of each product are settled before any stock arrives.

## Goals

1. A supplier of either kind **(call)** adds the products they intend to supply in the portal.
2. Staff accept each one, reject it, or request changes. The supplier can then edit it and send it back.
3. For partners, every product carries its own commission rate, 15% or more, and both sides have agreed to it before
   the product goes live.
4. Accepting creates the product in Inventory with no stock, or links it to a product we already sell.

## Non-goals

- Suppliers changing the price or commission rate of an accepted product. Staff still do that in Inventory.
- Loading many products from a file. One at a time for now.
- Ordering from a proposal. Purchases and partner stock are recorded as they are today.
- Using a pay up front supplier's agreed price to fill in a purchase.

## Approaches

| | How | Trade-off |
|---|---|---|
| **A. A separate proposal record (recommended)** | A proposal has its own list, status and history. The product is created only when it is accepted. | A new record type and a few new calls, but nothing unaccepted can reach sales, POS, stock or reports. |
| B. Create the product straight away, marked "pending" | One record from start to finish. | Every list, the POS, purchases, reports and Explore must remember to leave pending products out. One miss and an unreviewed product can be sold. |
| C. Reuse Inventory's Requests tab | It already has approve and reject. | Those requests move stock between our own locations. They have no price, commission rate or supplier, and no way to send one back for changes. |

## Who sets the commission rate **(call)**

The partner proposes a rate for each product, next to its shelf price. If staff want a different one, they request
changes and can suggest a rate. The partner accepts the suggestion in one click or replies with their own. Staff cannot
change the rate while accepting, so what goes live is always what both sides agreed.

The alternative is that staff set the rate. Then the partner's form has no rate field, and the partner confirms our
rate before the product goes live.

## What the supplier does

**Products** in the portal gets an **Add product** button and, above the products on our shelves, a **Products you've
offered** list of everything not yet accepted, plus accepted ones waiting for their first delivery.

| Field | Who | Required |
|---|---|---|
| Product name, category, unit | both | yes |
| Carton weight (kg) | both, when the unit is Cartons | yes |
| Shelf price (for Cartons: the carton price and the price per kg) | partners | yes |
| Commission rate (%) | partners | yes, 15 to 100 |
| We agree to credit sales of this product | partners | off by default |
| Your price to Fudfarmer, per unit | pay up front | yes |
| How much you can supply a month | both | no |
| Photo | both | no |
| Note for Fudfarmer | both | no |

- Partners see the split as they type: "At ₦10,000 and 18%, you earn ₦8,200 and Fudfarmer keeps ₦1,800."
- While a product is waiting, they can edit or withdraw it.
- When changes are requested, they see our note and any suggested rate, with two ways to answer:
  - **Use 22% and resubmit**, which changes only the rate
  - **Edit and resubmit**
- A rejected product shows the reason and can't be reopened. They can offer it again as a new one.
- A second open proposal with the same name is refused: "You've already offered this product." **(call)**

## What staff do

**Suppliers** gets two tabs: **Suppliers** (the page as it is now, nothing removed) and **Product reviews**, with the
number waiting. The list shows product, supplier, kind, price, commission rate, when it was sent, and status. It opens
on those waiting, oldest first, and filters by status and supplier. The supplier's drawer shows the same proposals under
Products.

Opening one shows every field, the photo, the split, what changed since the last version ("Shelf price ₦9,000, was
₦10,000"), and the history of notes. For a partner it also lists the commission rates on their other products.

| Action | What it needs | What happens |
|---|---|---|
| **Accept** | Location. For pay up front, also our selling price. | Creates the product with no stock, the supplier set, and for partners the agreed shelf price, commission rate and credit choice. Staff may tidy the name, category, photo and minimum stock, and set Compare with. Price, rate, unit and credit choice are fixed. |
| **Accept as a product we already sell** (pay up front only) | Pick the product | Nothing new is created. A partner product can't be matched, because the partner owns that stock. |
| **Request changes** | A note. A suggested rate is optional, 15% or more (partners). | Goes back to the supplier. |
| **Reject** | A reason, and a confirm step | Final. |

## The commission rate elsewhere

- The wording is always **Commission rate** for partners, never "margin". The stock list's Margin column, which already
  shows a partner product's rate, says "commission" under the figure.
- A partner's Products tab in the Sales OS drawer lists each product with its shelf price, commission rate and what the
  partner earns per unit, including products with no deliveries yet. The portal shows the partner the same.
- When staff change the rate of a live product, the partner is emailed the old and new rates. Past sales keep the rate
  they were sold at, as they do now. **(call)**

## Rules

- **Statuses:** Waiting for review → Accepted, Rejected, Changes requested or Withdrawn. Changes requested → Waiting for
  review (resubmitted) or Withdrawn. Accepted, Rejected and Withdrawn are final.
- **Stale reviews:** a decision names the version it was made on. If the supplier has edited since, it is refused:
  "Ade Farms changed this product since you opened it. Check the new details."
- **Changed supplier type:** if the supplier was switched between partner and pay up front after sending, it can't be
  accepted; staff request changes so the right prices are given.
- **Deactivated supplier:** their proposals can't be accepted.
- **Privacy:** the supplier never sees who reviewed it, our selling price, the product it was matched to, or the rates of
  other partners. Pay up front suppliers never see a commission rate.
- **Emails:** every decision is emailed to the supplier's email and everyone with portal access.
- **Alerts:** staff who can review get an alert for each new or resubmitted product.
- **Permission:** *Review supplier products*, Company Admin by default. It covers creating the product on acceptance.

## What's left to the builder

Screen layout within the existing kit, field names in the backend contract, sample data, and the exact empty states.
As with the rest of the portal, the backend isn't in this repo: this builds the screens, the rules with tests, mock mode
and the written contract.
