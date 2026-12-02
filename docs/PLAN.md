# Portfolio Rebalancer — Architecture and Progress

## Goal

Build a local-first, single-user web application for a long-term investor. The app allocates new deposits across existing portfolio components to move them toward their target weights. It never recommends selling or places orders.

## Architecture

- **Application:** Next.js with TypeScript and a responsive React UI.
- **Storage:** SQLite with Drizzle ORM for components, holdings, transactions, settings, cached market data, and calculation history.
- **Calculation engine:** Pure TypeScript functions with Vitest unit tests.
- **Market data:** Swappable provider interfaces, initially backed by Yahoo Finance for securities, CoinGecko for crypto, and an FX provider for conversion to the configured base currency.
- **Refresh and caching:** Server-side cache with explicit timestamps and errors; refresh on page load, every 15 minutes while open, and on demand. Manual prices are supported and always labeled.
- **Scheduling:** A server-side monthly scheduler creates saved rebalance calculations. Notification adapters support Telegram and SMTP email; browser notifications are available while the app is open.
- **Security and deployment:** Optional local password, no accounts or cloud storage, Docker support, and Raspberry Pi-compatible images.

## Delivery stages

- [ ] **1. Foundation:** Scaffold the app, database, Docker setup, test framework, and this progress document.
- [ ] **2. Calculation engine:** Target validation, deposit-only allocation, minimum orders, and whole/fractional-unit rounding with required unit tests.
- [ ] **3. Portfolio data:** Component, holding, transaction, and settings management with example seed data.
- [ ] **4. Market data:** Price and FX providers, caching, refresh scheduling, errors, stale labels, and manual fallbacks.
- [ ] **5. Dashboard:** Summary table, current and target allocation charts, status highlighting, totals, and timestamps.
- [ ] **6. Rebalancing workflow:** Calculator UI, resulting allocations, leftover cash, CSV/text export, and calculation history.
- [ ] **7. Bitcoin boost:** Optional 200-day-average rule with visible inputs, configurable factors, and a cap.
- [ ] **8. Operations:** Monthly scheduler, notifications, password protection, and complete setup/provider documentation.
- [ ] **9. Verification:** Full tests, lint, production build, Docker validation, and mobile UI checks.

## Required calculation coverage

- Targets do not sum to 100%.
- Zero holdings.
- One component is far over target.
- Deposit is smaller than the positive gaps.
- Deposit is larger than the positive gaps.
- Whole-unit rounding and leftover cash.

## Constraints

- No sell recommendations, broker connections, order placement, trading signals, or tax advice.
- No invented market data. Fetch failures and stale/manual values are shown explicitly.
- All user data remains on the machine running the application.

## Progress log

- 2026-12-02: Architecture approved; implementation started.
