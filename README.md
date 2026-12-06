# SplitFree

**Live:** https://splitfree-six.vercel.app

Split trip and flatmate expenses for free. No daily limits, no accounts, no backend: the whole group lives in the link.

## Features
- **Country picker** on first launch: sets language (English / Hrvatski), default currency and number format
- **Uneven splits**: equal, by shares (2:1:1), by percentage, or exact amounts
- **Multiple currencies**: pay in HUF, settle in EUR. Type a rate or fetch today's ECB rate. The group currency can be **changed any time**: expenses keep their original amounts, recorded payments are converted once, with a preview and undo
- **Receipt scanning**: snap a receipt and the total and shop name fill themselves in. Runs on the phone (Tesseract.js); the photo is never uploaded
- **Settle up** in the fewest payments (e.g. 10 IOUs → 3 payments), **mark as paid**, and **Pay buttons** that open PayPal (amount pre-filled) or Revolut
- **Edit** any expense, **copy a summary** for WhatsApp, **share by link or QR code**
- **Start over** safely: a new round (clear expenses, keep people) or a new group, with Undo. Previous groups stay under **Recent groups** on the device
- Works **offline** after the first visit (service worker), installable as an app

No VAT/tax maths, on purpose: receipt totals already include tax (EU law requires consumer prices to include VAT; US sales tax is added at the till), so adding it again would double-count.

## Engineering notes
- **Integer money everywhere.** Amounts are stored in minor units (cents, whole forints, yen), and the decimals per currency come from the platform's ISO 4217 data. `parseAmount` understands both `1.234,56` and `1,234.56`.
- **Largest-remainder allocation** (`allocate` in `src/lib/money.ts`): every split type goes through one function that floors each share and hands leftover units to the biggest remainders, so splits always add up to the exact total. It uses BigInt internally.
- **Exact currency conversion** (`toBase` in `src/lib/currency.ts`): rates are stored as scaled integers and converted with BigInt and half-up rounding. A foreign expense is converted once, then split, so the parts still add up exactly.
- **Changing currency** (`rebaseState` in `src/lib/rebase.ts`): re-expresses every rate against the new base with BigInt and converts payments once; tests check balances still sum to zero and match the old ones at the rate.
- **Greedy settle-up** (`src/lib/settle.ts`): the biggest debtor pays the biggest creditor until everyone is even. It takes at most *people − 1* transfers.
- **URL state** (`src/lib/urlState.ts`), versioned (v1 to v3) so old links still open: JSON packed into short arrays, compressed with the browser's built-in `CompressionStream('deflate-raw')`, base64url-encoded. Decoding validates every index, amount, currency and split, and sanitises payment usernames, so a tampered link is rejected instead of crashing.
- **Receipt parsing** (`src/lib/receipt.ts`): picks the largest amount on a "total" line in several languages (TOTAL, UKUPNO, SUMME…) and ignores subtotal, VAT, tip and change lines.
- **Tests:** 65 unit tests (Vitest) and 16 end-to-end tests (Playwright) on a phone-sized browser, including scanning a real receipt photo. CI runs both on every push.

## Run
```bash
npm install
npm run dev        # local dev (copies the OCR engine into public/ocr first)
npm test           # unit tests
npm run test:e2e   # end-to-end tests (set CHROME_PATH to use an installed Chrome)
npm run build      # production build in dist/
```
Deploys as a static site with no server config.

## Shipping an update
1. Write a one-line "what's new" in both languages in `release-notes.json`.
2. Push to `main`. Vercel deploys automatically.

Every build publishes `/version.json` with its version (the Git commit) and those notes. Open copies of the app check it on start, when brought back to the foreground and every 30 minutes, and show a **New version available · Refresh** banner. Old share links keep working across versions.

## Limits
- A link is a snapshot, not live sync: after changes, share the new link.
