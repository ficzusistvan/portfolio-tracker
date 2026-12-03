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
  code?: string;
  details?: string[];
}

export function usePortfolio() {
  const [data, setData] = useState<PortfolioResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsGoogleAuth, setNeedsGoogleAuth] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNeedsGoogleAuth(false);
    try {
      const res = await fetch("/api/portfolio");
      const json = (await res.json()) as PortfolioResponse & {
        error?: string;
        code?: string;
      };
      if (!res.ok) {
        const authRequired =
          res.status === 401 ||
          json.code === "GOOGLE_NOT_CONNECTED" ||
          json.code === "GOOGLE_AUTH_EXPIRED";
        if (authRequired) {
          setData(null);
          setNeedsGoogleAuth(true);
        }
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

  return { data, loading, error, needsGoogleAuth, reload };
}
