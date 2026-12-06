# SplitFree

Split trip and flatmate expenses for free. No daily limits, no accounts, no backend: the whole group lives in the link.

## Features
- Add people and expenses (who paid, who shares it)
- **Settle up** in the fewest payments (e.g. 10 IOUs → 3 payments)
- **Share by link**: the group is compressed into the URL hash, so anyone with the link sees the same balances
- Works **offline** after the first visit (service worker)
- Mobile-first, dark UI

## Engineering notes
- **Integer cents everywhere.** `parseCents` turns `"12,50"` into `1250`; floats never touch a balance. `splitEvenly(1000, 3)` gives `[334, 333, 333]`, so splits always add back up to the exact total.
- **Greedy settle-up** (`src/lib/settle.ts`): the biggest debtor pays the biggest creditor until everyone is even. It takes at most *people − 1* transfers, and money only moves from people who owe to people who are owed.
- **URL state** (`src/lib/urlState.ts`): JSON packed into short arrays, compressed with the browser's built-in `CompressionStream('deflate-raw')`, then base64url-encoded. Decoding validates every index and amount, so a tampered or truncated link is rejected instead of crashing the app. The hash never reaches a server.
- **24 unit tests** (Vitest) for parsing, rounding, zero-sum balances, settle-up limits, the demo trip and the link round-trip.

## Run
```bash
npm install
npm run dev        # local dev
npx vitest run     # tests
npm run build      # production build in dist/
```
Deploys as a static site (Vercel, Netlify, GitHub Pages) with no server config.

## Limits (v1)
- A link is a snapshot, not live sync: after changes, share the new link.
- Even splits only; one currency (EUR).
