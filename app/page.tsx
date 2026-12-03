"use client";

import { useCallback, useEffect, useState } from "react";
import { AllocationCharts } from "@/src/components/AllocationCharts";
import { AllocationTable } from "@/src/components/AllocationTable";
import { GroupAllocation } from "@/src/components/GroupAllocation";
import { PricePair } from "@/src/components/PricePair";
import { ValueChart } from "@/src/components/ValueChart";
import { usePortfolio } from "@/src/hooks/usePortfolio";
import { compareNames } from "@/src/domain/sort";
import { formatTimestamp } from "@/src/lib/format";

export default function DashboardPage() {
  const { data, loading, error, needsGoogleAuth, reload } = usePortfolio();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);

  const refreshPrices = useCallback(async () => {
    setRefreshing(true);
    setRefreshMsg(null);
    try {
      const res = await fetch("/api/prices/refresh", { method: "POST" });
      const json = (await res.json()) as {
        error?: string;
        errors?: Array<{ component: string; message: string }>;
      };
      if (!res.ok) throw new Error(json.error ?? "Refresh failed");
      if (json.errors && json.errors.length > 0) {
        setRefreshMsg(
          `Updated with issues: ${json.errors
            .map((e) => e.component)
            .sort(compareNames)
            .join(", ")}`,
        );
      } else {
        setRefreshMsg("Prices updated.");
      }
      await reload();
    } catch (e) {
      setRefreshMsg(e instanceof Error ? e.message : "Refresh failed");
    } finally {
      setRefreshing(false);
    }
  }, [reload]);

  useEffect(() => {
    const id = window.setInterval(() => {
      void refreshPrices();
    }, 15 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [refreshPrices]);

  if (loading && !data) {
    return <p className="text-[var(--muted)]">Loading portfolio…</p>;
  }

  if (error && !data) {
    return (
      <div className="surface rounded p-4 text-[var(--danger)]">
        <p className="font-medium">Could not load portfolio</p>
        <p className="mt-1 text-sm">{error}</p>
        {needsGoogleAuth ? (
          <a
            href="/api/auth/google"
            className="mt-3 btn-primary inline-block rounded px-3 py-1.5 text-sm"
          >
            Connect Google account
          </a>
        ) : (
          <button
            type="button"
            className="mt-3 btn-primary rounded px-3 py-1.5 text-sm"
            onClick={() => void reload()}
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
            Overview
          </p>
          <h1 className="font-display text-2xl tracking-tight sm:text-3xl">Dashboard</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Last price update: {formatTimestamp(data.lastPriceUpdate)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshPrices()}
            disabled={refreshing}
            className="btn-primary rounded px-3 py-2 text-sm disabled:opacity-60"
          >
            {refreshing ? "Refreshing…" : "Refresh prices"}
          </button>
          {!data.targetsValid && (
            <span className="rounded-md bg-[var(--over-bg)] px-2 py-1 text-xs text-[var(--over)]">
              {data.targetError ?? "Targets must sum to 100%"}
            </span>
          )}
          {data.pendingWrites > 0 && (
            <span className="rounded-md bg-[var(--over-bg)] px-2 py-1 text-xs text-[var(--over)]">
              {data.pendingWrites} unsaved sheet write(s)
            </span>
          )}
        </div>
      </section>

      {(data.orphanedTransactions?.length ?? 0) > 0 && (
        <div className="rounded-md bg-[var(--over-bg)] px-3 py-2 text-sm text-[var(--over)]">
          Transactions exist for unknown component(s): {data.orphanedTransactions?.join(", ")}. Update their component name or restore the component so they are included in holdings.
        </div>
      )}

      {refreshMsg && (
        <p className="text-sm text-[var(--muted)]">{refreshMsg}</p>
      )}

      <section className="surface p-4 sm:p-5">
        <p className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--muted)]">
          Total portfolio value
        </p>
        <div className="mt-1">
          <PricePair
            amount={data.totalValueEur}
            currency={data.settings.baseCurrency}
            baseCurrency={data.settings.baseCurrency}
            fxRates={data.fxRates}
            layout="inline"
            primaryClassName="block text-3xl font-semibold tracking-tight text-[var(--accent)] sm:text-4xl"
            secondaryClassName="mt-1 text-sm text-[var(--muted)]"
          />
        </div>
      </section>

      <GroupAllocation
        groups={data.groups ?? []}
        baseCurrency={data.settings.baseCurrency}
        fxRates={data.fxRates}
      />
      <AllocationCharts rows={data.allocation} />
      <ValueChart
        data={data.valueHistory}
        baseCurrency={data.settings.baseCurrency}
        fxRates={data.fxRates}
      />
      <AllocationTable
        rows={data.allocation}
        prices={data.prices}
        baseCurrency={data.settings.baseCurrency}
        fxRates={data.fxRates}
      />
    </div>
  );
}
