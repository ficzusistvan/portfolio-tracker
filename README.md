# Portfolio Rebalancer

**Single-user web app for long-term, buy-and-hold investors.** It never recommends selling. When you have new money to invest, it tells you how to split that deposit across your holdings so the portfolio moves back toward your target weights.

Your data lives in a Google Sheet named [`portfolio-tracker`](./USER_GUIDE.md) in your own Drive (no separate database). You can open or edit the sheet anytime. Optional local “memory” mode is available for demos without Google.

| | |
|---|---|
| **For** | People who DCA / deposit monthly into a fixed ETF/crypto allocation |
| **Not for** | Active trading, tax-loss harvesting, broker automation, or sell-side rebalancing |
| **Stack** | Next.js, TypeScript, Google Sheets API, Yahoo Finance + CoinGecko |
| **Guide** | **[USER_GUIDE.md](./USER_GUIDE.md)** — first-time setup & how to use it ongoing |

### How it works (short)

1. Define **components** and **target %** (must sum to 100%).
2. Log **transactions**; holdings = sum of units.
3. Refresh **prices**, see the **dashboard**.
4. Enter a **deposit** → get a buy-only plan → execute at your broker → record the buys.

## Features

- Components with target weights (must sum to 100%)
- Holdings from a Transactions ledger (fractional units supported)
- Price refresh (Yahoo Finance for ETFs/stocks, CoinGecko for crypto) + FX to your base currency
- Dashboard with allocation table, donut charts, value history
- Rebalance calculator (water-filling allocation, min order enforcement, whole/fractional units with leftover redistribution, shared-ticker venue selection, optional Bitcoin boost)
- Save plan to history / copy text / export CSV (does **not** auto-write purchases)
- Monthly schedule + browser notifications
- Optional `APP_PASSWORD` gate for home-network use

## Quick start (memory mode)

```bash
npm install --legacy-peer-deps
cp .env.example .env
# STORAGE_MODE=memory
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Example components are seeded automatically.

```bash
npm test
```

## Google Sheets setup (OAuth)

1. Create a project in [Google Cloud Console](https://console.cloud.google.com/).
2. Enable **Google Sheets API** and **Google Drive API**.
3. Configure OAuth consent (External or Internal). Add yourself as a test user if the app is in testing.
4. Create OAuth client credentials: **Web application**
   - Authorized redirect URI: `http://localhost:3000/api/auth/google/callback`
5. Put credentials in `.env`:

```env
STORAGE_MODE=google
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
GOOGLE_TOKEN_PATH=.data/google-token.json
# Optional: pin an existing spreadsheet
# GOOGLE_SPREADSHEET_ID=
```

6. Start the app and open **Settings → Connect Google account** (or `/api/auth/google`).
7. On first ready call, the app searches Drive for a spreadsheet named exactly `portfolio-tracker`.
   - If missing → creates it with tabs + example components + default settings.
   - If present → validates headers and **never overwrites** existing data.
   - With `drive.file` scope, search only sees files this app created/opened. To use a sheet you created manually, set `GOOGLE_SPREADSHEET_ID` or open/create it through the app once.

### Deploying on Vercel

Vercel’s filesystem is ephemeral, so **`GOOGLE_TOKEN_PATH` will not persist**. Use an env refresh token instead:

1. Complete OAuth once locally (step 6). Open `.data/google-token.json` and copy `refresh_token`.
2. In Vercel → Project → Settings → Environment Variables, set:
   - `STORAGE_MODE=google`
   - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REDIRECT_URI=https://YOUR_DOMAIN/api/auth/google/callback` (add the same URI in Google Cloud)
   - `GOOGLE_REFRESH_TOKEN=<paste refresh_token>`
   - optional `GOOGLE_SPREADSHEET_ID`
3. Do **not** set `GOOGLE_TOKEN_PATH` on Vercel (or set it to `none`). The app detects `VERCEL=1` and will not write under `/var/task/.data`.
4. When `GOOGLE_REFRESH_TOKEN` is set, that value is used and disk persistence is skipped.
5. If you complete OAuth on Vercel itself, the callback page shows the `refresh_token` once so you can paste it into env vars (it cannot save a file there).

If Google ever invalidates the refresh token, authorize again and update the Vercel env var.

### Sheet tabs

| Tab | Columns |
|---|---|
| Components | name, type, ticker, currency, broker, target_percent, fractional, group |
| Transactions | date, component, units, price, currency, note |
| Prices | component, last_price, currency, price_eur, source, updated_at, status |
| PriceHistory | date, component, value_eur, total_eur |
| Settings | key, value |
| RebalanceHistory | date, deposit_eur, plan_json, leftover_eur, note |

If a header is renamed or a tab is missing, the app shows a clear schema error instead of guessing.

## Adding a price provider

1. Implement `PriceProvider` in `src/prices/` (`supports` + `fetchPrice`).
2. Register it in `createDefaultPriceProviders()` in `src/prices/factory.ts`.
3. Prefer caching + clear errors; never invent prices. On failure, refresh marks `error` and may keep a previous quote as `stale`.

FX uses Frankfurter (ECB). Swap `FrankfurterFxProvider` the same way.

## Scheduling & notifications

- Settings: day of month + `HH:MM`, default deposit, `notify_channel=browser`.
- A minute cron (via `instrumentation.ts` + `node-cron`) runs the monthly path once when due.
- On-demand: `POST /api/rebalance/run-scheduled` or **Calculate now** on the Rebalance page.
- Browser notifications: allow permission in the browser; the client polls `/api/notifications/pending`.

Set `DISABLE_SCHEDULER=1` to turn the cron off.

## Docker (Raspberry Pi / home server)

```bash
cp .env.example .env   # fill Google + optional APP_PASSWORD
mkdir -p data
docker compose up --build -d
```

Token file persists under `./data` → `/app/.data`. Prefer Tailscale or LAN-only exposure; use `APP_PASSWORD` if reachable more widely.

## Architecture

- `src/domain` — pure rebalance math (no I/O), Vitest-covered
- `src/storage` — `Storage` interface, in-memory fake, Google Sheets adapter + write queue
- `src/prices` — swappable providers + FX
- `app/api/*` — Next.js route handlers
- `app/*` — UI (Dashboard, Rebalance, Components, Transactions, Settings)

## Out of scope

No broker connections, no automatic orders, no sell recommendations, no tax advice.
