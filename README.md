# SplitFree

[![CI](https://github.com/vadlja19/splitfree/actions/workflows/ci.yml/badge.svg)](https://github.com/vadlja19/splitfree/actions/workflows/ci.yml)

**Live app: https://splitfree-six.vercel.app** · try **"Or try an example trip"** on the first screen

Split trip and flatmate expenses for free. No daily limits, no accounts, no backend: the whole group lives in the link.

<p align="center">
  <img src="docs/screenshots/1-expenses.png" width="260" alt="Expense list for a 4-person weekend trip, €718.30 total">
  <img src="docs/screenshots/2-settle-up.png" width="260" alt="Settle up: 10 IOUs reduced to 3 payments">
  <img src="docs/screenshots/3-uneven-split.png" width="260" alt="Adding an expense split by shares 2:1:1:2">
</p>

## Why I built it
Popular bill-splitting apps limit free users (daily expense caps, ads, sign-ups). A group of friends on a weekend trip only needs three things: write down who paid, see who owes whom, and settle in as few payments as possible. SplitFree does that with no sign-up and nothing to install.

## Features
- **Uneven splits**: equal, by shares (2:1:1), by percentage, or exact amounts
- **Multiple currencies**: pay in HUF, settle in EUR. Type a rate or fetch today's ECB rate
- **Settle up** in few payments (the example trip: 10 IOUs → 3 payments), **mark as paid**, and **Pay buttons** that open PayPal (amount pre-filled) or Revolut
- **Receipt scanning**: snap a receipt and the total and shop name fill in. Runs on the phone (Tesseract.js), so the photo is never uploaded
- **Country picker** on first launch: sets language (English / Hrvatski), default currency and number format
- **Edit** any expense, **copy a summary** for WhatsApp, **share by link or QR code**
- Works **offline** after the first visit (service worker) and installs as an app

No VAT/tax maths, on purpose: receipt totals already include tax (EU consumer prices must include VAT; US sales tax is added at the till), so adding it again would count it twice.

---

## Architecture

```mermaid
flowchart LR
    UI["React UI"] -->|"state change"| ENC["pack → JSON → deflate → base64url"]
    ENC -->|"history.replaceState"| HASH["URL #s=…"]
    HASH -->|"open link / hashchange"| DEC["decode + validate every field"]
    DEC --> UI
    UI --> CALC["netBalances → settleUp"]
```

Everything runs in the browser. The pure logic lives in `src/lib/` (money maths, splitting, settle-up, URL encoding), with no React in it, so it is easy to unit-test. The components only display that logic and pass user actions to it.

### 1. The group lives in the URL hash (`#s=…`)
`src/lib/urlState.ts` turns the whole group into a link:

1. **Pack**: the state becomes short arrays instead of verbose JSON, for example an expense is stored as `["Dinner", 11260, 0, [0,1,2,3]]` (description, amount in cents, payer index, who shares it).
2. **Compress**: the browser's built-in `CompressionStream('deflate-raw')`, so no compression library is needed.
3. **Encode**: base64url, so the result is safe to put in a URL.

The example trip (4 people, 10 expenses) becomes a **289-character** hash. Everything after `#` stays in the browser and is never sent to the server, so the hosting provider never sees anyone's expenses.

Decoding is treated as **untrusted input**. A link can be edited by hand, so every person index, amount, currency code and split is checked, and payment usernames are sanitised. A tampered link shows an error instead of crashing the app or producing wrong balances. The format is **versioned** (v1 → v3), so links shared before newer features existed still open.

### 2. Why no backend: trade-offs
| | Stateless, link-based (chosen) | Server + database |
|---|---|---|
| Cost to run | $0 (static hosting) | Database, auth, maintenance |
| Privacy | Data never leaves the group's phones | Stored on a server I'd have to secure |
| Sign-up | None: open the link | Accounts, passwords, recovery |
| Offline | Works fully | Needs sync logic |
| Live sync | ❌ A link is a snapshot: after changes, share the new link | ✅ Everyone sees updates |
| Conflicts | Two people editing old links create two versions | Server is the single source of truth |
| Size limit | Link grows with the group (fine for trips and flatmates) | No practical limit |

For a weekend trip or a shared flat, the missing live sync costs less than accounts and a server would. If the app ever needed live sync, the `pack`/`unpack` format could be kept and stored on a server as well.

### 3. Money is integers, never floats
JavaScript numbers are floating point, so `0.1 + 0.2 !== 0.3`. All amounts are stored as **integer minor units** (cents, whole forints, yen). How many decimals each currency uses comes from the platform's ISO 4217 data (`Intl.NumberFormat`), not a hard-coded table.

Every split type (equal, shares, percent, exact) goes through **one function**, `allocate` in `src/lib/money.ts`, using the **largest-remainder method**:

```
€100.00 split three ways = 10000 cents / 3 = 3333.33 each
floor each share     → 3333 + 3333 + 3333 = 9999   (1 cent missing)
give the leftover cent to the biggest remainder → [3334, 3333, 3333] = 10000 ✓
```

It uses `BigInt` internally so `total × weight` can't overflow, and ties go to whoever comes first in the list, so the same input always gives the same result.

### 4. Debt simplification (`src/lib/settle.ts`)
1. **Net balances**: for each person, *what they paid − their share of each expense*. Positive means they should get money back, negative means they owe. The balances always add up to zero.
2. **Greedy settle-up**: the biggest debtor pays the biggest creditor as much as possible. Each payment brings at least one person to zero, so it takes **at most people − 1 payments**.

In the example trip, settling every expense separately would take **10 payments**. Netting first reduces it to **3**.

*Trade-off:* finding the true minimum number of payments is an NP-hard problem (it means searching for subgroups whose balances cancel out). The greedy method is fast and predictable, never makes someone who owes money receive any, and always stays within people − 1 payments. In rare cases an exact search could save one more payment, but it would take exponential time, so I chose greedy.

### 5. Settlements offset balances; they never edit history
Marking a transfer as **Paid** doesn't change or delete any expense. It adds a separate **payment** record (`from`, `to`, `amount`) that the balance calculation adds in afterwards:

```ts
for (const p of payments) {
  balances[p.from] += p.amount;  // the payer owes less
  balances[p.to]   -= p.amount;  // the receiver is owed less
}
```

So:
- The full expense list always stays visible and editable.
- **Undo** just removes the payment record and the old balances come back.
- An expense added **after** settling only creates the new debt.
- A partial payment or an overpayment is handled correctly (an overpayment turns into money owed back).

### 6. Currencies
A foreign expense is **converted once, then split**. Splitting first and converting each share separately would round each share on its own, and the parts could stop adding up to the total. Rates are stored as scaled integers and converted with `BigInt` and half-up rounding (`toBase` in `src/lib/currency.ts`).

---

## Bugs & edge cases solved
Each problem below is covered by a test, so it can't come back unnoticed.

| Problem | What would go wrong | Fix | Guarded by |
|---|---|---|---|
| **Cent-rounding drift** | €100 / 3 = €33.33 × 3 = €99.99, a cent disappears and balances don't add up to zero | Largest-remainder `allocate`: one function for every split type | `money.test.ts`: *always sums to the exact total*; `settle.test.ts`: *cent remainders never drift* |
| **Rounding across currencies** | Converting each person's share separately makes the parts add up to more or less than the converted total | Convert the expense once, then split the converted amount | `settle.test.ts`: *exact amounts in a foreign currency still add up after conversion* |
| **Ambiguous number input** | `1.234` means 1.234 in English but 1234 in Croatian | `parseAmount`: 3 digits after the last separator = thousands; both `1.234,56` and `1,234.56` work | `money.test.ts`: `parseAmount` cases (*parses 1.234*, *parses 1,234.56*…) |
| **Stale URL writes** | Compression is async: a slow encode of an *older* state could finish last and overwrite the URL with old data | Each effect cancels its pending write when state changes again; `replaceState` avoids filling the back button history | `App.tsx` sync effect (timing-dependent, so not unit-tested); E2E *the link carries the whole group to another phone* covers the round-trip |
| **Tampered or old links** | A hand-edited link with an index of 99 would crash the app or produce wrong balances | Versioned format and strict validation of every field on decode | `url.test.ts`: *rejects tampered data*, *still opens links made by v1* |
| **Settling, then adding more** | Clearing history on settle-up would lose the expense record; ignoring payments would show debts that were already paid | Payments are separate records that offset balances | `settle.test.ts`: *after settling up* (6 tests) |
| **Overpayment and undo** | Paying €40 on a €30 debt, or undoing a "Paid", could leave balances wrong | Payments are plain signed offsets, so both cases just work | `settle.test.ts`: *overpaying flips the direction*, *undoing a payment restores the previous balances* |

## Testing
- **62 unit tests** (Vitest) for the money maths: unequal splits, cent remainders, currency conversion, debt simplification, payments after settlement, URL encoding round-trips and tamper rejection, receipt parsing, and that both languages have every string.
- **12 end-to-end tests** (Playwright) that drive the real production build in a phone-sized browser, including scanning a real Croatian receipt photo.
- **CI** (GitHub Actions) type-checks, builds and runs both test suites on every push.

```bash
npm test           # unit tests
npm run test:e2e   # end-to-end tests (set CHROME_PATH to use an installed Chrome)
```

## Run locally
```bash
npm install
npm run dev        # local dev (copies the OCR engine into public/ocr first)
npm run build      # production build in dist/
```
Deploys as a static site with no server config.

## Tech stack
TypeScript · React 19 · Vite · Vitest · Playwright · Tesseract.js (on-device OCR) · Service worker (offline) · GitHub Actions · Vercel

## Shipping an update
1. Write a one-line "what's new" in both languages in `release-notes.json`.
2. Push to `main`. Vercel deploys automatically.

Every build publishes `/version.json` with its version (the Git commit) and those notes. Open copies of the app check it on start, when brought back to the foreground and every 30 minutes, and show a **New version available · Refresh** banner. Old share links keep working across versions.

## Limits
- A link is a snapshot, not live sync: after changes, share the new link.
- The group currency can only be changed before the first expense.
