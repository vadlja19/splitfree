# SplitFree

Split trip and flatmate expenses for free. No daily limits, no accounts, no backend: the whole group lives in the link.

## Features
- Add people and expenses (who paid, who shares it)
- **Uneven splits**: equal, by shares (2:1:1), by percentage, or exact amounts per person
- **Edit** any expense by tapping it
- **Settle up** in the fewest payments (e.g. 10 IOUs → 3 payments)
- **Mark as paid**: record a payment and the balances update
- **Copy as text**: a settle-up summary ready to paste into WhatsApp
- **Share by link or QR code**: the group is compressed into the URL hash, so anyone with the link sees the same balances
- Works **offline** after the first visit (service worker)
- Mobile-first, dark UI

## Engineering notes
- **Integer cents everywhere.** `parseCents` turns `"12,50"` into `1250`; floats never touch a balance.
- **Largest-remainder allocation** (`allocate` in `src/lib/money.ts`): every split type (equal, shares, percent) goes through one function that gives each person the floor of their exact share, then hands the leftover cents to the biggest fractional remainders. `allocate(1000, [1, 1, 1])` → `[334, 333, 333]`, and 33.33% / 33.33% / 33.34% of €10 → `[333, 333, 334]`. Splits always add up to the exact total.
- **Greedy settle-up** (`src/lib/settle.ts`): the biggest debtor pays the biggest creditor until everyone is even. It takes at most *people − 1* transfers, and money only moves from people who owe to people who are owed.
- **Payments as their own entries**: marking a transfer as paid adds a payment that moves the balances, instead of editing history.
- **URL state** (`src/lib/urlState.ts`), versioned so links from v1 still open: JSON packed into short arrays, compressed with the browser's built-in `CompressionStream('deflate-raw')`, then base64url-encoded. Decoding validates every index and amount, so a tampered or truncated link is rejected instead of crashing the app. The hash never reaches a server.
- **33 unit tests** (Vitest) for parsing, allocation, every split type, payments, settle-up limits, the link round-trip and old-link compatibility.

## Run
```bash
npm install
npm run dev        # local dev
npx vitest run     # tests
npm run build      # production build in dist/
```
Deploys as a static site (Vercel, Netlify, GitHub Pages) with no server config.

## Limits
- A link is a snapshot, not live sync: after changes, share the new link.
- One currency (EUR).
