import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Guide · Portfolio Rebalancer",
  description:
    "How to set up Portfolio Rebalancer and use it each time you deposit new money.",
};

const TOC = [
  { href: "#menus", label: "Menus" },
  { href: "#setup", label: "First-time setup" },
  { href: "#ongoing", label: "Each deposit" },
  { href: "#sheets", label: "Sheet tabs" },
  { href: "#limits", label: "What it does not do" },
  { href: "#checklist", label: "Checklist" },
];

export default function GuidePage() {
  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
          How to use it
        </p>
        <h1 className="font-display text-2xl tracking-tight sm:text-3xl">Guide</h1>
        <p className="max-w-3xl text-sm leading-relaxed text-[var(--muted)]">
          This app helps a long-term, buy-and-hold investor decide how to split{" "}
          <strong className="font-medium text-[var(--foreground)]">new money</strong>{" "}
          across holdings so the portfolio moves toward its target weights. It{" "}
          <strong className="font-medium text-[var(--foreground)]">
            never recommends selling
          </strong>
          .
        </p>
        <p className="max-w-3xl text-sm leading-relaxed text-[var(--muted)]">
          With Google storage, your data lives in a spreadsheet named{" "}
          <Code>portfolio-tracker</Code> in your own Drive. You can open that
          sheet anytime and edit it by hand. In memory mode, the same steps
          apply inside the app; nothing is written to Drive.
        </p>
        <nav aria-label="On this page" className="flex flex-wrap gap-2 pt-1">
          {TOC.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded border border-[var(--border)] px-3 py-1 text-sm text-[var(--header-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </header>

      <section aria-label="Mental model" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <ModelCard href="/components" title="Components" body="What you want to own, and in what proportions." />
        <ModelCard href="/transactions" title="Transactions" body="What you already bought. Holdings are the sum of units." />
        <ModelCard href="/" title="Dashboard" body="Where you stand now: value, weights, and prices." />
        <ModelCard href="/rebalance" title="Rebalance" body="What to buy with the next deposit. Buys only." />
      </section>

      <Section id="menus" title="What each menu item does">
        <div className="surface overflow-x-auto rounded">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] text-[var(--muted)]">
              <tr>
                <th className="px-3 py-3 font-medium">Menu</th>
                <th className="px-3 py-3 font-medium">Purpose</th>
              </tr>
            </thead>
            <tbody>
              <MenuRow
                href="/"
                label="Dashboard"
                purpose="Portfolio overview: total value, current vs target allocation, charts, and a detailed table. Refresh live prices here."
              />
              <MenuRow
                href="/rebalance"
                label="Rebalance"
                purpose="Main tool: enter a deposit amount, get a buy plan in your base currency (price, amount, and units). Save, copy, or export the plan."
              />
              <MenuRow
                href="/components"
                label="Components"
                purpose="Define what you invest in (ETFs, stocks, crypto, and so on) and each target %. Targets must sum to 100%."
              />
              <MenuRow
                href="/transactions"
                label="Transactions"
                purpose="Ledger of purchases. Your holdings equal the sum of units per component."
              />
              <MenuRow
                href="/settings"
                label="Settings"
                purpose="Default deposit, schedule, min order size, Bitcoin boost rule, notifications, and the Google connection."
              />
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="setup" title="First-time setup">
        <Step n={1} title="Run the app and connect Google">
          <ol className="list-decimal space-y-2 pl-5">
            <li>Open the app in your browser.</li>
            <li>
              Go to <PageLink href="/settings">Settings</PageLink> and choose{" "}
              <strong className="font-medium text-[var(--foreground)]">
                Connect Google account
              </strong>
              . Approve access, and the sign-in stays in this browser. The same
              button works locally and on Vercel.
            </li>
            <li>
              Confirm a spreadsheet named <Code>portfolio-tracker</Code> appears
              in your Drive, or set <Code>GOOGLE_SPREADSHEET_ID</Code> if you
              already have one.
            </li>
          </ol>
          <p>
            On first create, the sheet is seeded with example components (S&amp;P
            500, MSCI World, EM, TVBETETF, Bitcoin). Treat those as editable
            examples, not advice.
          </p>
        </Step>

        <Step n={2} title="Set your components and targets">
          <p>
            On <PageLink href="/components">Components</PageLink> (or the
            sheet’s Components tab):
          </p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>Edit or replace the example rows with your real holdings.</li>
            <li>
              For each row set:
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--muted)]">
                <li>
                  <strong className="font-medium text-[var(--foreground)]">name</strong>{" "}
                  — unique display name, also used to match transactions (renaming a component leaves existing transactions under the old name and triggers a warning)
                </li>
                <li>
                  <strong className="font-medium text-[var(--foreground)]">type</strong>{" "}
                  — <Code>etf</Code>, <Code>stock</Code>, <Code>index_fund</Code>, or{" "}
                  <Code>crypto</Code>
                </li>
                <li>
                  <strong className="font-medium text-[var(--foreground)]">ticker</strong>{" "}
                  — Yahoo Finance symbol for ETFs and stocks (for example{" "}
                  <Code>IWDA.AS</Code>), CoinGecko id for crypto (for example{" "}
                  <Code>bitcoin</Code>)
                </li>
                <li>
                  <strong className="font-medium text-[var(--foreground)]">currency</strong>{" "}
                  — RON, EUR, or USD
                </li>
                <li>
                  <strong className="font-medium text-[var(--foreground)]">broker</strong>{" "}
                  — free text, optional
                </li>
                <li>
                  <strong className="font-medium text-[var(--foreground)]">group</strong>{" "}
                  — optional sleeve, such as Equities or Crypto. Components that
                  share a group are totaled on the dashboard.
                </li>
                <li>
                  <strong className="font-medium text-[var(--foreground)]">target %</strong>{" "}
                  — desired weight. Components with the same ticker share this
                  weight, and it is counted once.
                </li>
                <li>
                  <strong className="font-medium text-[var(--foreground)]">fractional</strong>{" "}
                  — on for crypto, and for any asset you can buy in fractions
                </li>
              </ul>
            </li>
            <li>
              Make sure every component has a unique name and non-negative target percents that{" "}
              <strong className="font-medium text-[var(--foreground)]">sum to 100%</strong>.
              The app blocks saving otherwise.
            </li>
            <li>
              Click <strong className="font-medium text-[var(--foreground)]">Save</strong>.
            </li>
          </ol>
        </Step>

        <Step n={3} title="Enter what you already own">
          <p>
            Get the units you already hold into{" "}
            <PageLink href="/transactions">Transactions</PageLink>.
          </p>
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded border border-[var(--border)] bg-[var(--background)] p-4">
              <h3 className="font-display text-base">Option A — Full history</h3>
              <p className="mt-2">
                Best if you have records. Add one row per past purchase: date,
                component name (must match Components), units, price paid
                (optional), currency, and a note.
              </p>
              <p className="mt-2">
                Holdings become the sum of all units. Useful if you want a
                complete ledger in the sheet.
              </p>
            </div>
            <div className="rounded border border-[var(--border)] bg-[var(--background)] p-4">
              <h3 className="font-display text-base">Option B — Opening balance</h3>
              <p className="mt-2">
                Faster. For each holding, add one transaction with the total
                units you own now.
              </p>
              <p className="mt-2">
                Rebalancing mainly needs units times the live price. You do not
                need perfect historical cost data for the calculator to work.
                After that, log only new buys.
              </p>
            </div>
          </div>
          <div className="surface overflow-x-auto rounded">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                <tr>
                  <th className="px-3 py-3 font-medium">Field</th>
                  <th className="px-3 py-3 font-medium">Example</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-[var(--border)]/70">
                  <td className="px-3 py-2 font-medium">date</td>
                  <td className="px-3 py-2 text-[var(--muted)]">Today, or an “as of” date</td>
                </tr>
                <tr className="border-b border-[var(--border)]/70">
                  <td className="px-3 py-2 font-medium">component</td>
                  <td className="px-3 py-2 text-[var(--muted)]">Exact name from Components</td>
                </tr>
                <tr className="border-b border-[var(--border)]/70">
                  <td className="px-3 py-2 font-medium">units</td>
                  <td className="px-3 py-2 text-[var(--muted)]">Total units you own now</td>
                </tr>
                <tr className="border-b border-[var(--border)]/70">
                  <td className="px-3 py-2 font-medium">price</td>
                  <td className="px-3 py-2 text-[var(--muted)]">
                    Approximate average or current price (optional for rebalancing)
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-medium">note</td>
                  <td className="px-3 py-2 text-[var(--muted)]">
                    <Code>Opening balance</Code>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Step>

        <Step n={4} title="Refresh prices">
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              Open the <PageLink href="/">Dashboard</PageLink>.
            </li>
            <li>
              Click{" "}
              <strong className="font-medium text-[var(--foreground)]">
                Refresh prices
              </strong>
              .
            </li>
            <li>Check the status on each row:</li>
          </ol>
          <ul className="grid gap-2 sm:grid-cols-2">
            <StatusItem tone="ok" label="ok" text="Live price stored." />
            <StatusItem
              tone="stale"
              label="stale"
              text="Previous price kept after a failed refresh, and labeled as such."
            />
            <StatusItem
              tone="error"
              label="error"
              text="Could not fetch. Fix the ticker, or enter a manual price."
            />
            <StatusItem tone="manual" label="manual" text="You typed the price." />
          </ul>
          <p>
            Fix wrong tickers on <PageLink href="/components">Components</PageLink>,
            then refresh again.
          </p>
        </Step>

        <Step n={5} title="Configure Settings">
          <p>
            Optional, and useful. Open <PageLink href="/settings">Settings</PageLink>.
          </p>
          <div className="surface overflow-x-auto rounded">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                <tr>
                  <th className="px-3 py-3 font-medium">Setting</th>
                  <th className="px-3 py-3 font-medium">Meaning</th>
                </tr>
              </thead>
              <tbody>
                <SettingRow
                  name="Base currency"
                  meaning="RON, EUR, or USD. Prices and values across the app are shown in all 3 currencies (with your base or native currency first). Changing it clears cached prices — refresh prices on the Dashboard before rebalancing."
                />
                <SettingRow
                  name="Default monthly deposit"
                  meaning="Prefills the Rebalance amount in your base currency."
                />
                <SettingRow
                  name="Schedule day and time"
                  meaning="When the app can auto-run a plan (day 1–28, HH:MM) and notify you."
                />
                <SettingRow
                  name="Minimum order size"
                  meaning="Orders below this threshold (including after whole-share rounding) are skipped and redistributed across remaining underweight holdings."
                />
                <SettingRow
                  name="Bitcoin boost rule"
                  meaning="Optional. Increases Bitcoin’s share of the deposit when price is below its 200-day average. Thresholds are decimals between 0 and 1 (e.g. 0.15 for 15%). Only applies to explicit Bitcoin tickers/names, and also runs on scheduled rebalances."
                />
                <SettingRow
                  name="Notification channel"
                  meaning="Set to browser to allow browser notifications for scheduled plans."
                  last
                />
              </tbody>
            </table>
          </div>
          <p>Save when done.</p>
        </Step>

        <Step n={6} title="Sanity-check the Dashboard">
          <p>You should see:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Total portfolio value</li>
            <li>Group totals, when any component has a group</li>
            <li>Current % vs target %</li>
            <li>Underweight rows in green and overweight rows in red</li>
            <li>Donut charts for current vs target</li>
          </ul>
          <p>
            If totals look wrong, recheck units on{" "}
            <PageLink href="/transactions">Transactions</PageLink> and prices
            after a refresh.
          </p>
        </Step>
      </Section>

      <Section id="ongoing" title="How to use it ongoing">
        <Step n={1} title="Monthly investing">
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              <PageLink href="/">Dashboard</PageLink> →{" "}
              <strong className="font-medium text-[var(--foreground)]">
                Refresh prices
              </strong>
              . Every held or non-zero-target component needs a valid price before rebalancing (stale prices are allowed with a warning; <Code>error</Code> prices block calculation until refreshed or entered manually).
            </li>
            <li>
              Open <PageLink href="/rebalance">Rebalance</PageLink>. Confirm or
              edit the deposit amount in your base currency. If Bitcoin boost is
              enabled, the 200-day average is auto-filled from the latest price
              refresh (you can override it manually if needed). Click{" "}
              <strong className="font-medium text-[var(--foreground)]">
                Calculate now
              </strong>
              .
            </li>
            <li>
              Read the buy plan. New money is allocated using water-filling so
              already-overweight holdings are never bought, and leftover cash
              from whole-share rounding is redistributed to underweight holdings
              without pushing satisfied positions over target. For each
              component you see price, buy amount, units, resulting % of the new
              invested total (summing to 100%), target %, and any uninvested
              leftover cash. If a ticker is held across multiple brokers, use
              the <strong className="font-medium text-[var(--foreground)]">Buy at</strong>{" "}
              selector to pick which lot (and fractional setting) to buy with.
            </li>
            <li>
              Execute at your broker. Place the buys yourself. The app does not
              connect to brokers or place orders.
            </li>
            <li>
              Optionally choose{" "}
              <strong className="font-medium text-[var(--foreground)]">
                Save to history
              </strong>
              . That appends the plan to the sheet’s RebalanceHistory tab. It
              does not record purchases as transactions.
            </li>
            <li>
              Log what you actually bought on{" "}
              <PageLink href="/transactions">Transactions</PageLink>: one row
              per fill, with units and price if you have it. That keeps holdings
              accurate for next time.
            </li>
            <li>
              Use{" "}
              <strong className="font-medium text-[var(--foreground)]">
                Copy as text
              </strong>{" "}
              or{" "}
              <strong className="font-medium text-[var(--foreground)]">
                Export CSV
              </strong>{" "}
              if you want the plan in notes or a spreadsheet.
            </li>
          </ol>
        </Step>

        <Step n={2} title="On schedule">
          <p>
            If you set a day and time and <Code>notify_channel</Code> is{" "}
            <Code>browser</Code>:
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Allow notifications in the browser when prompted.</li>
            <li>
              At that day, once the clock reaches the scheduled time and this
              site is open, the app refreshes prices (including the Bitcoin
              200-day average), runs the default deposit calculation with the
              Bitcoin boost rule if enabled, saves it to history, and queues a
              browser notification with the buy summary.
            </li>
            <li>
              You can trigger the same path with{" "}
              <strong className="font-medium text-[var(--foreground)]">
                Calculate now
              </strong>
              .
            </li>
          </ul>
          <p>
            Open the site on the scheduled day, after the scheduled time. While
            the site is open it runs that month’s plan once and can show a
            browser notification.
          </p>
        </Step>

        <Step n={3} title="After every purchase">
          <p>
            Always append to <PageLink href="/transactions">Transactions</PageLink>.
            If you only save a plan to history and skip Transactions, the
            Dashboard will understate what you own.
          </p>
        </Step>

        <Step n={4} title="Changing targets">
          <p>
            Edit <PageLink href="/components">Components</PageLink>, keep the
            sum at 100%, and save. The next rebalance uses the new targets.
            There are still no sell recommendations — only how to steer with
            new cash.
          </p>
        </Step>

        <Step n={5} title="Editing in Google Sheets">
          <p>
            You can edit the same tabs directly in Drive. Use the fixed header
            names, and do not rename columns. After sheet edits, reload the
            app. If a header is wrong, the app shows a schema error instead of
            guessing.
          </p>
        </Step>
      </Section>

      <Section id="sheets" title="Sheet tabs">
        <div className="surface overflow-x-auto rounded">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] text-[var(--muted)]">
              <tr>
                <th className="px-3 py-3 font-medium">Tab</th>
                <th className="px-3 py-3 font-medium">Role</th>
              </tr>
            </thead>
            <tbody>
              <SheetRow name="Components" role="Universe and target weights" />
              <SheetRow name="Transactions" role="Buy ledger, which becomes holdings" />
              <SheetRow name="Prices" role="Latest price per component" />
              <SheetRow name="PriceHistory" role="Daily value snapshots for the chart" />
              <SheetRow name="Settings" role="Key/value app settings" />
              <SheetRow name="RebalanceHistory" role="Past buy plans (plan_json)" last />
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="limits" title="What this app does not do">
        <ul className="surface space-y-2 rounded p-4 text-sm">
          <li>No automatic broker orders.</li>
          <li>No sell recommendations, and no “rebalance by selling winners.”</li>
          <li>No trading signals or tax advice.</li>
          <li>
            <strong className="font-medium">Save to history</strong> on Rebalance
            is not the same as recording a purchase. Use Transactions for that.
          </li>
        </ul>
      </Section>

      <Section id="checklist" title="Quick checklist">
        <div className="grid gap-3 lg:grid-cols-2">
          <Checklist
            title="First time"
            items={[
              "Google connected, or the sheet is available",
              "Components and targets sum to 100%",
              "Opening balances or full transaction history entered",
              "Prices refreshed and looking right",
              "Settings (deposit, schedule) set",
            ]}
          />
          <Checklist
            title="Each deposit"
            items={[
              "Refresh prices",
              "Calculate rebalance",
              "Buy at your broker",
              "Save the plan to history (optional)",
              "Add Transactions for what you bought",
            ]}
          />
        </div>
      </Section>
    </div>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-36 space-y-4 md:scroll-mt-24">
      <h2 className="font-display text-2xl tracking-tight">{title}</h2>
      <div className="space-y-4 text-sm leading-relaxed text-[var(--muted)]">
        {children}
      </div>
    </section>
  );
}

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <article className="surface space-y-3 rounded p-4">
      <h3 className="flex items-baseline gap-3 font-display text-lg text-[var(--foreground)]">
        <span className="text-sm tabular-nums text-[var(--accent)]">
          {String(n).padStart(2, "0")}
        </span>
        {title}
      </h3>
      {children}
    </article>
  );
}

function ModelCard({
  href,
  title,
  body,
}: {
  href: string;
  title: string;
  body: string;
}) {
  return (
    <Link
      href={href}
      className="surface block rounded p-4 transition-colors hover:border-[var(--accent)]"
    >
      <p className="font-display text-base text-[var(--foreground)]">{title}</p>
      <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">{body}</p>
    </Link>
  );
}

function MenuRow({
  href,
  label,
  purpose,
}: {
  href: string;
  label: string;
  purpose: string;
}) {
  return (
    <tr className="border-b border-[var(--border)]/70 last:border-b-0">
      <td className="px-3 py-3 align-top">
        <PageLink href={href}>{label}</PageLink>
      </td>
      <td className="px-3 py-3 text-[var(--muted)]">{purpose}</td>
    </tr>
  );
}

function SettingRow({
  name,
  meaning,
  last = false,
}: {
  name: string;
  meaning: string;
  last?: boolean;
}) {
  return (
    <tr className={last ? "" : "border-b border-[var(--border)]/70"}>
      <td className="px-3 py-2 align-top font-medium text-[var(--foreground)]">
        {name}
      </td>
      <td className="px-3 py-2 text-[var(--muted)]">{meaning}</td>
    </tr>
  );
}

function SheetRow({
  name,
  role,
  last = false,
}: {
  name: string;
  role: string;
  last?: boolean;
}) {
  return (
    <tr className={last ? "" : "border-b border-[var(--border)]/70"}>
      <td className="px-3 py-2 font-medium text-[var(--foreground)]">{name}</td>
      <td className="px-3 py-2 text-[var(--muted)]">{role}</td>
    </tr>
  );
}

function StatusItem({
  tone,
  label,
  text,
}: {
  tone: "ok" | "stale" | "error" | "manual";
  label: string;
  text: string;
}) {
  const toneClass =
    tone === "ok"
      ? "bg-[var(--under-bg)] text-[var(--under)]"
      : tone === "error"
        ? "bg-[var(--danger-bg)] text-[var(--danger)]"
        : tone === "manual"
          ? "bg-[var(--accent-soft)] text-[var(--accent)]"
          : "bg-[var(--input-bg)] text-[var(--muted)]";

  return (
    <li className="flex items-start gap-2 rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2">
      <span className={`mt-0.5 rounded px-1.5 py-0.5 text-xs font-medium ${toneClass}`}>
        {label}
      </span>
      <span>{text}</span>
    </li>
  );
}

function Checklist({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="surface rounded p-4">
      <h3 className="font-display text-base text-[var(--foreground)]">{title}</h3>
      <ul className="mt-3 space-y-2">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2">
            <span
              aria-hidden
              className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[var(--border)] text-[10px] text-[var(--accent)]"
            >
              ✓
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PageLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="font-medium text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-2 hover:decoration-[var(--accent)]"
    >
      {children}
    </Link>
  );
}

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="break-all rounded bg-[var(--input-bg)] px-1.5 py-0.5 text-[0.85em] text-[var(--foreground)]">
      {children}
    </code>
  );
}
