"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { RebalancePlan } from "@/src/domain/types";
import { formatPlanAsCsv, formatPlanAsText } from "@/src/domain/rebalance";
import { usePortfolio } from "@/src/hooks/usePortfolio";
import { formatEur, formatPct, formatUnits } from "@/src/lib/format";

export default function RebalancePage() {
  const { data, loading, error, reload } = usePortfolio();
  const [deposit, setDeposit] = useState<string>("");
  const [plan, setPlan] = useState<RebalancePlan | null>(null);
  const [btcAvg, setBtcAvg] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const groupByName = useMemo(() => {
    const groups = new Map<string, string>();
    for (const component of data?.components ?? []) {
      if (component.group) groups.set(component.name, component.group);
    }
    return groups;
  }, [data?.components]);

  useEffect(() => {
    if (data && deposit === "") {
      setDeposit(String(data.settings.defaultDeposit));
    }
  }, [data, deposit]);

  const calculate = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/rebalance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          depositEur: Number(deposit),
          bitcoinAverage200d: btcAvg ? Number(btcAvg) : undefined,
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
  }, [deposit, btcAvg]);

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

      <section className="surface space-y-4 rounded p-4">
        <label className="block text-sm">
          Investment amount (EUR)
          <input
            type="number"
            min={0}
            step="1"
            value={deposit}
            onChange={(e) => setDeposit(e.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2"
          />
        </label>

        {data.settings.bitcoinRule.enabled && (
          <label className="block text-sm">
            Bitcoin 200-day average (EUR) — optional for boost rule
            <input
              type="number"
              min={0}
              step="1"
              value={btcAvg}
              onChange={(e) => setBtcAvg(e.target.value)}
              className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2"
              placeholder="Required to apply Bitcoin boost"
            />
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
          <div className="surface grid gap-3 rounded p-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-[var(--muted)]">Deposit</p>
              <p className="font-display text-xl">{formatEur(plan.depositEur)}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--muted)]">New total</p>
              <p className="font-display text-xl">{formatEur(plan.newTotalEur)}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--muted)]">Leftover cash</p>
              <p className="font-display text-xl">{formatEur(plan.leftoverEur)}</p>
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
                <li>Price: {formatEur(plan.bitcoinBoost.price)}</li>
                <li>200-day average: {formatEur(plan.bitcoinBoost.average200d)}</li>
                <li>
                  Discount: {(plan.bitcoinBoost.discountFraction * 100).toFixed(1)}%
                </li>
                <li>
                  BTC amount: {formatEur(plan.bitcoinBoost.bitcoinAmountBefore)} →{" "}
                  {formatEur(plan.bitcoinBoost.bitcoinAmountAfter)}
                </li>
              </ul>
            </div>
          )}

          <ul className="space-y-2 md:hidden">
            {plan.lines.map((line) => (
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
                    {line.skippedForMinOrder && (
                      <span className="mt-0.5 block text-xs font-normal text-[var(--over)]">
                        skipped (min order)
                      </span>
                    )}
                  </p>
                  <p className="shrink-0 font-medium tabular-nums">
                    {formatEur(line.amountEur)}
                  </p>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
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
            ))}
          </ul>

          <div className="surface hidden overflow-x-auto rounded md:block">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                <tr>
                  <th className="px-3 py-3 font-medium">Component</th>
                  <th className="px-3 py-3 font-medium">Buy EUR</th>
                  <th className="px-3 py-3 font-medium">Units</th>
                  <th className="px-3 py-3 font-medium">Result %</th>
                  <th className="px-3 py-3 font-medium">Target %</th>
                </tr>
              </thead>
              <tbody>
                {plan.lines.map((line) => (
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
                      {line.skippedForMinOrder && (
                        <span className="ml-2 text-xs text-[var(--over)]">
                          skipped (min order)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">
                      {formatEur(line.amountEur)}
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
                ))}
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
