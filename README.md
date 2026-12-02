# Thailand Wallet 🇹🇭

**Live app:** https://adhamhammad.github.io/Thailand-Wallet/

A private, offline-first travel finance PWA. It tracks three balances: cash and card in your chosen home currency
(USD by default, any currency selectable), plus THB cash. It also covers
currency exchanges, cash and card expenses, analytics and backups. All data stays on your phone in
IndexedDB. There is no account, no server and nothing is uploaded.

## Stack
React 19 · TypeScript · Vite · Tailwind CSS v4 · Dexie (IndexedDB) · Recharts · vite-plugin-pwa (Workbox)

## Home currency
Pick it during onboarding, or later in Settings → Home currency. Internally the two home wallets keep their
original field names (`usdCash`, `usdCard`), so existing data never needs migrating. Only labels and
formatting follow the chosen currency, and changing it never converts amounts.
If you get extra home-currency cash during the trip, add it in Settings → Starting balances.

## How the accounting works
Balances are never stored and edited directly. Each transaction stores its inputs (amount, rate, fee)
plus its exact impact on each wallet (`usdCashDelta`, `usdCardDelta`, `thbCashDelta`).
Current balance = starting balance + sum of deltas, calculated in integer cents.
So editing or deleting an old transaction removes its old impact and applies the new one exactly once.
Each transaction keeps its own rate, so later rate changes never affect it. A write that would push
any wallet below zero is rejected inside the same database transaction.

## Commands
```bash
npm install
npm run dev        # local dev server
npm test           # financial unit tests (Vitest + fake-indexeddb)
npm run build      # type-check + production build to dist/
npm run e2e        # end-to-end browser test of dist/ (Playwright/Chromium)
npm run e2e-update # tests the in-app Update flow (version A → B) and Auto theme
npm run icons      # regenerate icons + iOS splash screens
```

## Deploying (all free)
- **Netlify Drop:** run `npm run build`, then drag the `dist` folder (or `thailand-wallet-site.zip`) onto https://app.netlify.com/drop
- **Netlify via Git:** connect the repo. `netlify.toml` is already configured.
- **GitHub Pages:** push to a GitHub repo, then set Settings → Pages → Source to "GitHub Actions".
  `.github/workflows/deploy.yml` builds with the right base path.
- **Cloudflare Pages:** build command `npm run build`, output folder `dist`.

## Updating the app
Change the code, bump `version` in `package.json`, then rebuild and redeploy. Installed copies detect the
new version and show an "Update" banner. Updating only replaces app files. The IndexedDB data is never
touched. If the database schema ever changes, add a new `this.version(n)` block in `src/lib/db.ts`
(never edit an existing one), so the data is migrated in place.

## Backups
Settings → Export backup (JSON). Restore with Settings → Import / restore backup, or with
"Restore from a backup" on the welcome screen. CSV export is available for spreadsheets.
