"use client";

import { useCallback, useEffect, useState } from "react";
import type { GroupAllocation } from "@/src/domain/groups";
import type { AllocationRow, Component, PriceQuote, Settings } from "@/src/domain/types";
import type { CurrencyRateMap } from "@/src/lib/format";

export interface PortfolioResponse {
  components: Component[];
  allocation: AllocationRow[];
  groups: GroupAllocation[];
  prices: PriceQuote[];
  settings: Settings;
  fxRates?: CurrencyRateMap;
  totalValueEur: number;
  targetsValid: boolean;
  targetError?: string | null;
  orphanedTransactions?: string[];
  lastPriceUpdate: string | null;
  pendingWrites: number;
  valueHistory: Array<{ date: string; totalEur: number }>;
  error?: string;
  details?: string[];
}

export function usePortfolio() {
  const [data, setData] = useState<PortfolioResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/portfolio");
      const json = (await res.json()) as PortfolioResponse & { error?: string };
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to load portfolio");
      }
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load portfolio");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, loading, error, reload };
}
