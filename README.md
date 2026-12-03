# FudFarmer Go

A mobile super-app for FudFarmer, a Nigerian cold-store and protein business.

It is a rebuild of the customer web app as a native app, shaped like Careem
rather than like a shop: the shelves are one thing it does, and the retail
points — the kitchen, the power bank cabinet, the Wi-Fi — are the others.
The wallet is the spine. Everything you can buy, you buy from it.

**This is a frontend. There is no backend here, and that is the point** —
see [Adapters](#adapters) below.

---

## Running it

```bash
npm install
npx expo start
```

Then press `i` for the iOS simulator, `a` for Android, or `w` for web.

```bash
npx tsc --noEmit   # types
npx expo lint      # lint
```

Expo SDK 58 · expo-router 58 · React Native 0.88 · React 19.3 · TypeScript
strict. **The React Compiler is on**, which rejects impure reads during
render — `Date.now()` in a component body is an error, not a warning, and
belongs in `src/lib` or an event handler.

---

## What it does

**Four tabs.** Home is the launcher and the day's news. Shop is nineteen
shelves and a basket. Wallet holds money, credit and tier rewards. You is
the account.

**Behind the launcher:**

| | |
|---|---|
| **Kitchen** | Prepared food, tied to the shop that cooks it. A cooked plate cannot be moved between shops, so the screen leads with whose kitchen the menu belongs to and offers to switch you to one that cooks. |
| **Charge** | Power bank rental. A wallet hold covers the daily cap while a unit is out. Nothing in the app ends a rental — the customer ends it by pushing the unit into a slot. |
| **Wi-Fi** | Time passes with per-pass credentials. The code dies with the pass, and an expired one stays on screen struck through rather than vanishing. |
| **Rewards** | The tier ladder. Rewards are products, not discounts. |
| **What's on** | Animal shares and sales for the shop you collect from. |

**Paying.** In-app checkout settles from the wallet. So do Wi-Fi passes and
animal shares. WhatsApp stays a first-class path beside it, because a share
or a bulk order is often a negotiation, and pushing that in-app would lose
the trade.

---

## Layout

```
src/
  app/           expo-router routes; (tabs) holds the four tabs
  components/    screen furniture — sheets, rows, cards
  lib/           state, rules and every adapter
  theme/         tokens: colour, type, spacing, shadow
assets/          Geist, 3D launcher objects, shelf icons, product shots
```

State lives in `src/lib` as external stores — `subscribe` / `snapshot`
pairs read through `useSyncExternalStore`, backed by `expo-sqlite/kv-store`
with a platform split for web. No effect copies storage into React state.

---

## Adapters

Each vertical talks to one small module in `src/lib`, and each of those
modules is a **mock with its boundary written down**. They exist because
the real integration genuinely cannot live on the phone, not because the
backend simply isn't built yet:

- **`charge.ts`** — the power bank vendor authenticates with an *operator*
  credential that reaches `pop-up-all`, `shutdown` and `unbind` across every
  cabinet, and whose responses carry each unit's fixed password. In an app
  bundle that is a master key on every customer's phone. Rental callbacks
  are HMAC-signed server-to-server, so a phone cannot reliably learn that a
  unit came back either. Six functions, swapped for FudFarmer's own
  endpoints later.
- **`wifi.ts`** — `mintLogin()` invents a username and password on the
  device. A credential the phone made up is not one the router has heard of;
  the real voucher is minted by the captive portal when payment clears. The
  countdown is a display, not enforcement — the Wi-Fi keeps working if this
  app is deleted.
- **`catalog.ts`, `crm.ts`** — the shelves and the customer, seeded from
  the business's own list.

Read the header comment before changing one. They say which parts are
load-bearing.

---

## Before this ships

Known and deliberate, not oversights:

- **Animal shares can oversell.** `sharesLeft` is a constant that never
  decrements, so the app cannot know a share filled an hour ago. Paying is
  described as money *held* against the request, settled by a person. The
  refund promise in that copy is a business rule nobody has confirmed.
- **Prices and tariffs are placeholders** — Wi-Fi plans, the power bank
  rate, cap and loss fee, and the kitchen's prep time. Each is flagged in
  code. Products the website never published a price for render "to
  confirm" rather than quoting a guess.
- **Credit scoring is designed, not built.** When it is, it must be built
  from repayment record, order consistency, volume and tenure — and must
  not touch the CRM's `segments`, which infer religion, employment and
  household. A score computed on the phone is a display, never a decision.
- **`nutrition.ts` and `behaviour.ts`** are ported from the web app and not
  yet wired to anything.
