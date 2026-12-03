"use client";

import { useCallback, useMemo, useState } from "react";
import { PricePair } from "@/src/components/PricePair";
import type { RebalancePlan } from "@/src/domain/types";
import { formatPlanAsCsv, formatPlanAsText } from "@/src/domain/rebalance";
import { usePortfolio } from "@/src/hooks/usePortfolio";
import { formatAllCurrencies, formatPct, formatUnits } from "@/src/lib/format";

export default function RebalancePage() {
  const { data, loading, error, reload } = usePortfolio();
  const [depositInput, setDepositInput] = useState<string | null>(null);
  const [plan, setPlan] = useState<RebalancePlan | null>(null);
  const [btcAvgInput, setBtcAvgInput] = useState<string | null>(null);
  const [preferredVenues, setPreferredVenues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const deposit =
    depositInput ?? (data ? String(data.settings.defaultDeposit) : "");
  const btcAvg =
    btcAvgInput ??
    (data?.settings.bitcoinAverage200d != null && data.settings.bitcoinAverage200d > 0
      ? String(Math.round(data.settings.bitcoinAverage200d * 100) / 100)
      : "");

  const baseCurrency = data?.settings.baseCurrency || "EUR";
  const planCurrency = plan?.baseCurrency || baseCurrency;
  const fxRates = data?.fxRates;

  // Use the aggregated position's group so split-group tickers match the dashboard.
  const groupByName = useMemo(() => {
    const groups = new Map<string, string>();
    for (const row of data?.allocation ?? []) {
      if (row.group) groups.set(row.component, row.group);
    }
    return groups;
  }, [data?.allocation]);

  const sharedTickerOptions = useMemo(() => {
    const byTicker = new Map<string, { ticker: string; names: string[] }>();
    for (const row of data?.allocation ?? []) {
      const ticker = row.ticker.trim();
      if (!ticker || row.lots.length <= 1) continue;
      byTicker.set(ticker.toLocaleLowerCase(), {
        ticker,
        names: row.lots.map((lot) => lot.component),
      });
    }
    return byTicker;
  }, [data?.allocation]);

  const quoteByName = useMemo(
    () => new Map((data?.prices ?? []).map((quote) => [quote.component, quote])),
    [data?.prices],
  );

  const calculate = useCallback(
    async (venueOverrides?: Record<string, string>) => {
      setBusy(true);
      setMessage(null);
      try {
        const venues = venueOverrides ?? preferredVenues;
        const res = await fetch("/api/rebalance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            depositEur: deposit === "" ? 0 : Number(deposit),
            bitcoinAverage200d: btcAvg ? Number(btcAvg) : undefined,
            preferredVenues: Object.keys(venues).length > 0 ? venues : undefined,
          }),
        });
        const json = (await res.json()) as { plan?: RebalancePlan; error?: string };
        if (!res.ok || !json.plan) throw new Error(json.error ?? "Calculate failed");
        setPlan(json.plan);
      } catch (e) {
        setMessage(e instanceof Error ? e.message : "Calculate failed");
      } finally {
        setBusy(false);
      }
    },
    [deposit, btcAvg, preferredVenues],
  );

  const onChangeVenue = (ticker: string, componentName: string) => {
    const next = { ...preferredVenues, [ticker.toLocaleLowerCase()]: componentName };
    setPreferredVenues(next);
    if (plan) {
      void calculate(next);
    }
  };

  const saveHistory = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      const res = await fetch("/api/rebalance/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          depositEur: plan.depositEur,
          leftoverEur: plan.leftoverEur,
          planJson: plan.lines,
          note: "Saved from app",
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Save failed");
      setMessage("Saved to Rebalance history. Purchases were NOT recorded as transactions.");
      await reload();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const copyText = async () => {
    if (!plan) return;
    await navigator.clipboard.writeText(formatPlanAsText(plan));
    setMessage("Copied buy plan as text.");
  };

  const exportCsv = () => {
    if (!plan) return;
    const blob = new Blob([formatPlanAsCsv(plan)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rebalance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return <p className="text-[var(--muted)]">Loading…</p>;
  }
  if (error && !data) {
    return <p className="text-[var(--danger)]">{error}</p>;
  }
  if (!data) return null;

  const missingPrices = data.components
    .filter((c) => c.targetPercent > 0)
    .filter((c) => {
      const quote = data.prices.find((p) => p.component === c.name);
      return !quote || !(quote.priceEur > 0);
    })
    .map((c) => c.name);

  const parsedDeposit = deposit === "" ? null : Number(deposit);
  const parsedBtcAvg = btcAvg === "" ? null : Number(btcAvg);

  return (
    <div className="space-y-6">
      <section>
        <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
          Buy plan
        </p>
        <h1 className="font-display text-2xl tracking-tight sm:text-3xl">Rebalance</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Split new money only. This app never recommends selling.
        </p>
      </section>

      {missingPrices.length > 0 && (
        <div className="rounded-md bg-[var(--over-bg)] px-3 py-2 text-sm text-[var(--over)]">
          Missing price for: {missingPrices.join(", ")}. Refresh prices on the Dashboard or enter a manual price before rebalancing.
        </div>
      )}

      {(data.orphanedTransactions?.length ?? 0) > 0 && (
        <div className="rounded-md bg-[var(--over-bg)] px-3 py-2 text-sm text-[var(--over)]">
          Transactions reference unknown component(s): {data.orphanedTransactions?.join(", ")}. They are excluded from current holdings.
        </div>
      )}

      <section className="surface space-y-4 rounded p-4">
        <label className="block text-sm">
          Investment amount ({baseCurrency})
          <input
            type="number"
            min={0}
            step="1"
            value={deposit}
            onChange={(e) => setDepositInput(e.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2"
          />
          {parsedDeposit != null && Number.isFinite(parsedDeposit) && parsedDeposit >= 0 ? (
            <span className="mt-1 block text-xs tabular-nums text-[var(--muted)]">
              {formatAllCurrencies({
                amount: parsedDeposit,
                currency: baseCurrency,
                baseCurrency,
                fxRates,
              })}
            </span>
          ) : null}
        </label>

        {data.settings.bitcoinRule.enabled && (
          <label className="block text-sm">
            Bitcoin 200-day average ({baseCurrency}) — optional override for boost rule
            <input
              type="number"
              min={0}
              step="any"
              value={btcAvg}
              onChange={(e) => setBtcAvgInput(e.target.value)}
              className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2"
              placeholder="Auto-filled on price refresh, or enter manually"
            />
            {parsedBtcAvg != null && Number.isFinite(parsedBtcAvg) && parsedBtcAvg > 0 ? (
              <span className="mt-1 block text-xs tabular-nums text-[var(--muted)]">
                {formatAllCurrencies({
                  amount: parsedBtcAvg,
                  currency: baseCurrency,
                  baseCurrency,
                  fxRates,
                })}
              </span>
            ) : null}
          </label>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void calculate()}
            className="btn-primary rounded px-3 py-2 text-sm disabled:opacity-60"
          >
            {busy ? "Working…" : "Calculate now"}
          </button>
        </div>
      </section>

      {message && <p className="text-sm text-[var(--muted)]">{message}</p>}

      {plan && (
        <section className="space-y-4">
          {(plan.warnings ?? []).length > 0 && (
            <div className="space-y-1 rounded-md bg-[var(--over-bg)] px-3 py-2 text-sm text-[var(--over)]">
              {(plan.warnings ?? []).map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </div>
          )}

          <div className="surface grid gap-3 rounded p-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-[var(--muted)]">Deposit</p>
              <PricePair
                amount={plan.depositEur}
                currency={planCurrency}
                baseCurrency={planCurrency}
                fxRates={fxRates}
                layout="inline"
                primaryClassName="block font-display text-xl"
              />
            </div>
            <div>
              <p className="text-xs text-[var(--muted)]">New invested total</p>
              <PricePair
                amount={plan.newTotalEur}
                currency={planCurrency}
                baseCurrency={planCurrency}
                fxRates={fxRates}
                layout="inline"
                primaryClassName="block font-display text-xl"
              />
            </div>
            <div>
              <p className="text-xs text-[var(--muted)]">Leftover cash</p>
              <PricePair
                amount={plan.leftoverEur}
                currency={planCurrency}
                baseCurrency={planCurrency}
                fxRates={fxRates}
                layout="inline"
                primaryClassName="block font-display text-xl"
              />
            </div>
          </div>

          {plan.bitcoinBoost && (
            <div className="surface rounded p-4 text-sm">
              <h3 className="font-display text-lg">Bitcoin rule</h3>
              <p className="mt-1 text-[var(--muted)]">
                {plan.bitcoinBoost.applied
                  ? `Applied ${plan.bitcoinBoost.multiplier}× boost.`
                  : "Boost not applied (price at/above average or no BTC share)."}
              </p>
              <ul className="mt-2 space-y-1 tabular-nums">
                <li>
                  Price:{" "}
                  {formatAllCurrencies({
                    amount: plan.bitcoinBoost.price,
                    currency: planCurrency,
                    baseCurrency: planCurrency,
                    fxRates,
                  })}
                </li>
                <li>
                  200-day average:{" "}
                  {formatAllCurrencies({
                    amount: plan.bitcoinBoost.average200d,
                    currency: planCurrency,
                    baseCurrency: planCurrency,
                    fxRates,
                  })}
                </li>
                <li>
                  Discount: {(plan.bitcoinBoost.discountFraction * 100).toFixed(1)}%
                </li>
                <li>
                  BTC amount:{" "}
                  {formatAllCurrencies({
                    amount: plan.bitcoinBoost.bitcoinAmountBefore,
                    currency: planCurrency,
                    baseCurrency: planCurrency,
                    fxRates,
                  })}{" "}
                  →{" "}
                  {formatAllCurrencies({
                    amount: plan.bitcoinBoost.bitcoinAmountAfter,
                    currency: planCurrency,
                    baseCurrency: planCurrency,
                    fxRates,
                  })}
                </li>
              </ul>
            </div>
          )}

          <ul className="space-y-2 md:hidden">
            {plan.lines.map((line) => {
              const tickerOptions = line.ticker
                ? sharedTickerOptions.get(line.ticker.toLocaleLowerCase())
                : undefined;
              const quote = quoteByName.get(line.component);
              return (
                <li key={line.component} className="surface rounded p-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 font-medium">
                      {line.component}
                      {groupByName.get(line.component) && (
                        <span className="mt-0.5 block text-xs font-normal text-[var(--muted)]">
                          {groupByName.get(line.component)}
                        </span>
                      )}
                      {(line.alsoHeldAt ?? []).length > 0 && (
                        <span className="mt-0.5 block text-xs font-normal text-[var(--muted)]">
                          Same target as {(line.alsoHeldAt ?? []).join(", ")}. Buy here.
                        </span>
                      )}
                      {tickerOptions && (
                        <label className="mt-1 flex items-center gap-1.5 text-xs font-normal text-[var(--muted)]">
                          Buy at:
                          <select
                            className="rounded border border-[var(--border)] bg-[var(--input-bg)] px-1.5 py-0.5 text-xs"
                            value={line.component}
                            onChange={(e) => onChangeVenue(tickerOptions.ticker, e.target.value)}
                          >
                            {tickerOptions.names.map((name) => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {line.skippedForMinOrder && (
                        <span className="mt-0.5 block text-xs font-normal text-[var(--over)]">
                          skipped (min order)
                        </span>
                      )}
                    </p>
                    <div className="shrink-0 text-right font-medium">
                      <PricePair
                        amount={line.amountEur}
                        currency={planCurrency}
                        baseCurrency={planCurrency}
                        fxRates={fxRates}
                      />
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-[var(--muted)]">Price</dt>
                      <dd>
                        <PricePair
                          amount={quote?.lastPrice && quote.lastPrice > 0 ? quote.lastPrice : line.priceEur}
                          currency={quote?.currency || planCurrency}
                          baseAmount={line.priceEur}
                          baseCurrency={planCurrency}
                          fxRates={fxRates}
                        />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--muted)]">Units</dt>
                      <dd className="tabular-nums">{formatUnits(line.units)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--muted)]">Result</dt>
                      <dd className="tabular-nums">{formatPct(line.resultingPercent)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--muted)]">Target</dt>
                      <dd className="tabular-nums">{formatPct(line.targetPercent)}</dd>
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>

          <div className="surface hidden overflow-x-auto rounded md:block">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                <tr>
                  <th className="px-3 py-3 font-medium">Component</th>
                  <th className="px-3 py-3 font-medium">Price</th>
                  <th className="px-3 py-3 font-medium">Buy</th>
                  <th className="px-3 py-3 font-medium">Units</th>
                  <th className="px-3 py-3 font-medium">Result %</th>
                  <th className="px-3 py-3 font-medium">Target %</th>
                </tr>
              </thead>
              <tbody>
                {plan.lines.map((line) => {
                  const tickerOptions = line.ticker
                    ? sharedTickerOptions.get(line.ticker.toLocaleLowerCase())
                    : undefined;
                  const quote = quoteByName.get(line.component);
                  return (
                    <tr
                      key={line.component}
                      className="border-b border-[var(--border)]/70"
                    >
                      <td className="px-3 py-2.5">
                        {line.component}
                        {groupByName.get(line.component) && (
                          <span className="mt-0.5 block text-xs text-[var(--muted)]">
                            {groupByName.get(line.component)}
                          </span>
                        )}
                        {(line.alsoHeldAt ?? []).length > 0 && (
                          <span className="mt-0.5 block text-xs text-[var(--muted)]">
                            Same target as {(line.alsoHeldAt ?? []).join(", ")}. Buy here.
                          </span>
                        )}
                        {tickerOptions && (
                          <label className="mt-1 inline-flex items-center gap-1.5 text-xs text-[var(--muted)]">
                            Buy at:
                            <select
                              className="rounded border border-[var(--border)] bg-[var(--input-bg)] px-1.5 py-0.5 text-xs"
                              value={line.component}
                              onChange={(e) => onChangeVenue(tickerOptions.ticker, e.target.value)}
                            >
                              {tickerOptions.names.map((name) => (
                                <option key={name} value={name}>
                                  {name}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        {line.skippedForMinOrder && (
                          <span className="ml-2 text-xs text-[var(--over)]">
                            skipped (min order)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <PricePair
                          amount={quote?.lastPrice && quote.lastPrice > 0 ? quote.lastPrice : line.priceEur}
                          currency={quote?.currency || planCurrency}
                          baseAmount={line.priceEur}
                          baseCurrency={planCurrency}
                          fxRates={fxRates}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <PricePair
                          amount={line.amountEur}
                          currency={planCurrency}
                          baseCurrency={planCurrency}
                          fxRates={fxRates}
                        />
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {formatUnits(line.units)}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {formatPct(line.resultingPercent)}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {formatPct(line.targetPercent)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveHistory()}
              className="btn-primary rounded px-3 py-2 text-sm"
            >
              Save to history
            </button>
            <button
              type="button"
              onClick={() => void copyText()}
              className="btn-secondary rounded px-3 py-2 text-sm"
            >
              Copy as text
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="btn-secondary rounded px-3 py-2 text-sm"
            >
              Export CSV
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
