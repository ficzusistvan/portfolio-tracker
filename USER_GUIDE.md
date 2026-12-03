# Portfolio Rebalancer — User guide

This app helps a long-term, buy-and-hold investor decide how to split **new money** across holdings so the portfolio moves toward its target weights. It **never recommends selling**.

All of your data lives in a Google Sheet named **`portfolio-tracker`**. You can open that sheet anytime and edit it by hand.

---

## What each menu item does

| Menu | Purpose |
|------|---------|
| **Dashboard** | Portfolio overview: total value, current vs target allocation, charts, and a detailed table. Refresh live prices here. |
| **Rebalance** | Main tool: enter a deposit amount, get a buy plan in your base currency (price, amount, and units). Save / copy / export the plan. |
| **Components** | Define what you invest in (ETFs, stocks, crypto, etc.) and each **target %**. Targets must sum to 100%. |
| **Transactions** | Ledger of purchases. Your holdings = the sum of units per component. |
| **Settings** | Default deposit, schedule, min order size, Bitcoin boost rule, notifications, Google connection. |

**Mental model**

- **Components** = what you want to own and in what proportions  
- **Transactions** = what you already bought  
- **Dashboard** = where you stand now  
- **Rebalance** = what to buy with the next deposit  

---

## First-time setup

### 1. Run the app and connect Google

1. Deploy or run the app (see [README.md](./README.md) for install, OAuth, and Vercel notes).
2. Open the app in your browser.
3. Go to **Settings → Connect Google account** and approve access. The sign-in stays in this browser, locally and on Vercel.
4. Confirm a spreadsheet named **`portfolio-tracker`** appears in your Drive (or set `GOOGLE_SPREADSHEET_ID` if you already have one).

On first create, the sheet is seeded with **example** components (S&P 500, MSCI World, EM, TVBETETF, Bitcoin). Treat those as editable examples, not advice.

### 2. Set your components and targets

On **Components** (or the sheet’s **Components** tab):

1. Edit or replace the example rows with your real holdings.
2. For each row set:
   - **name** — unique display name (also used to match transactions; renaming a component leaves older transactions orphaned and triggers a warning)
   - **type** — `etf`, `stock`, `index_fund`, or `crypto`
   - **ticker** — Yahoo Finance symbol for ETFs/stocks (e.g. `IWDA.AS`), CoinGecko id for crypto (e.g. `bitcoin`)
   - **currency** — trading currency of the price quote
   - **broker** — free text (optional)
   - **group** — optional sleeve, such as Equities or Crypto. Shared groups are totaled on the dashboard.
   - **target %** — desired weight (`0%` or higher). Components with the same ticker share this weight, and it is counted once.
   - **fractional** — on for crypto (and any asset you can buy in fractions)
3. Make sure every component has a unique name and non-negative target percents that **sum to 100%**. The app blocks saving otherwise.
4. Click **Save**.

### 3. Enter what you already own

You already bought ETFs, Bitcoin, etc. Get those units into **Transactions**.

#### Option A — Full history (best if you have records)

Add one row per past purchase: date, component name (must match Components), units, price paid (optional), currency, note.

Holdings become the sum of all units. Useful if you want a complete ledger in the sheet.

#### Option B — Opening balance (faster)

For each holding, add **one** transaction:

| Field | Example |
|-------|---------|
| date | Today (or “as of” date) |
| component | Exact name from Components |
| units | **Total units you own now** |
| price | Approximate average or current price (optional for rebalancing) |
| note | `Opening balance` |

Rebalancing mainly needs **units × live price**. You do not need perfect historical cost data for the calculator to work.

Then, going forward, log **only new buys** after each rebalance.

### 4. Refresh prices

1. Open **Dashboard**.
2. Click **Refresh prices**.
3. Check the table:
   - **ok** — live price stored
   - **stale** — previous price kept after a failed refresh (labeled)
   - **error** — could not fetch; fix the ticker or enter a manual price
   - **manual** — you typed the price

Fix wrong tickers on **Components**, then refresh again.

### 5. Configure Settings (optional but useful)

| Setting | Meaning |
|---------|---------|
| Base currency | `EUR`, `USD`, or `RON`. Prices and values across the app are shown in all 3 currencies (with your base or native currency first). Changing it invalidates cached prices — refresh prices on the Dashboard before rebalancing |
| Default monthly deposit | Prefills the Rebalance amount in your base currency |
| Schedule day + time | When the app can auto-run a plan (day `1`–`28`, `HH:MM`) and notify you |
| Minimum order size | Orders below this amount (including after whole-share rounding) are skipped and redistributed across remaining underweight holdings |
| Bitcoin boost rule | Optional: increase Bitcoin’s share of the deposit when price is below its 200-day average. Thresholds are decimals between `0` and `1` (e.g. `0.15` for 15%). Only applies to explicit Bitcoin tickers/names and also runs on scheduled rebalances |
| Notification channel | `browser` to allow browser notifications for scheduled plans |

Save when done.

### 6. Sanity-check the Dashboard

You should see:

- Total portfolio value  
- Current % vs target %  
- Underweight (green) and overweight (amber) highlights  
- Donut charts for current vs target  

If totals look wrong, recheck **units** on Transactions and **prices** after refresh.

---

## How to use it ongoing

### Monthly investing (typical flow)

1. **Dashboard → Refresh prices**  
   Every held or non-zero-target component needs a valid price before rebalancing (stale prices show a warning; `error` prices block rebalancing until refreshed or entered manually).

2. **Rebalance**  
   - Confirm or edit the deposit amount (in your base currency).  
   - If Bitcoin boost is enabled, the 200-day average is auto-filled from the latest price refresh (you can still override it manually).  
   - Click **Calculate now**.

3. **Read the buy plan**  
   New money is allocated with water-filling so already-overweight holdings are never bought, and leftover cash from whole-share rounding is redistributed to underweight holdings without pushing satisfied positions over target. For each component you see price, buy amount, units, resulting % of the new invested total (summing to 100%), target %, and any uninvested leftover cash. When a ticker is held across multiple brokers, use the **Buy at** selector to choose which lot (and fractional setting) to buy with.

4. **Execute at your broker**  
   Place the buys yourself. The app does not connect to brokers or place orders.

5. **Save the plan (optional)**  
   **Save to history** appends the plan to the sheet’s **RebalanceHistory** tab.  
   This does **not** record purchases as transactions.

6. **Log what you actually bought**  
   On **Transactions**, add a row for each fill (units, and price if you have it).  
   That keeps holdings accurate for next time.

7. **Optional exports**  
   **Copy as text** or **Export CSV** if you want the plan in notes or a spreadsheet.

### On schedule

If you set a day/time and `notify_channel = browser`:

- Allow notifications in the browser when prompted.
- On that day, once the clock reaches the scheduled time and this site is open, the app refreshes prices (including the Bitcoin 200-day average), runs the default deposit calculation with the Bitcoin boost rule if enabled, saves it to history, and queues a browser notification with the buy summary.
- You can also trigger the same path with **Calculate now** or the scheduled API when needed.

Open the site on the scheduled day, after the scheduled time. While the site is open it runs that month’s plan once.

### After every purchase (habit)

Always append to **Transactions**.  
If you only Save to history and skip Transactions, the Dashboard will understate what you own.

### Changing targets

Edit **Components**, keep the sum at 100%, Save.  
The next rebalance uses the new targets. Still no sell recommendations — only how to steer with new cash.

### Editing in Google Sheets

You can edit the same tabs directly in Drive. Use the fixed header names; do not rename columns. After sheet edits, reload the app. If a header is wrong, the app shows a schema error instead of guessing.

---

## Sheet tabs (reference)

| Tab | Role |
|-----|------|
| **Components** | Universe + target weights |
| **Transactions** | Buy ledger → holdings |
| **Prices** | Latest price per component |
| **PriceHistory** | Daily value snapshots for the chart |
| **Settings** | Key/value app settings |
| **RebalanceHistory** | Past buy plans (`plan_json`) |

---

## What this app does not do

- No automatic broker orders  
- No sell recommendations or “rebalance by selling winners”  
- No trading signals or tax advice  
- Rebalance **Save to history** ≠ recording a purchase (use Transactions for that)

---

## Quick checklist

**First time**

- [ ] Google connected / sheet available  
- [ ] Components + targets = 100%  
- [ ] Opening balances or full transaction history entered  
- [ ] Prices refreshed and looking right  
- [ ] Settings (deposit, schedule) set  

**Each deposit**

- [ ] Refresh prices  
- [ ] Calculate rebalance  
- [ ] Buy at broker  
- [ ] Save plan to history (optional)  
- [ ] Add Transactions for what you bought  
