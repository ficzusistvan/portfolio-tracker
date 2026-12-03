import { buildAllocation } from "@/src/domain/allocation";
import { aggregateByTicker } from "@/src/domain/ticker";
import { buildGroupAllocation, type GroupAllocation } from "@/src/domain/groups";
import { buildHoldings, totalValueEur } from "@/src/domain/holdings";
import { sortByName } from "@/src/domain/sort";
import { targetsSumTo100 } from "@/src/domain/targets";
import type {
  AllocationRow,
  Component,
  Holding,
  PriceHistoryRow,
  PriceQuote,
  Settings,
} from "@/src/domain/types";
import type { Storage } from "@/src/storage/types";

export interface PortfolioSnapshot {
  components: Component[];
  holdings: Holding[];
  allocation: AllocationRow[];
  groups: GroupAllocation[];
  prices: PriceQuote[];
  settings: Settings;
  totalValueEur: number;
  targetsValid: boolean;
  lastPriceUpdate: string | null;
  pendingWrites: number;
  priceHistory: PriceHistoryRow[];
}

export async function loadPortfolioSnapshot(
  storage: Storage,
): Promise<PortfolioSnapshot> {
  await storage.ensureReady();
  const [components, transactions, prices, settings, priceHistory] =
    await Promise.all([
      storage.listComponents(),
      storage.listTransactions(),
      storage.listPrices(),
      storage.getSettings(),
      storage.listPriceHistory(),
    ]);

  const namedComponents = sortByName(components, (component) => component.name);
  const holdings = buildHoldings(namedComponents, transactions, prices);
  const allocation = buildAllocation(aggregateByTicker(holdings));
  const lastPriceUpdate =
    prices
      .map((p) => p.updatedAt)
      .filter(Boolean)
      .sort()
      .at(-1) ?? null;

  return {
    components: namedComponents,
    holdings,
    allocation,
    groups: buildGroupAllocation(allocation),
    prices,
    settings,
    totalValueEur: totalValueEur(holdings),
    targetsValid: targetsSumTo100(components),
    lastPriceUpdate,
    pendingWrites: storage.pendingWriteCount(),
    priceHistory,
  };
}

/** Daily total series for the value chart (one point per date). */
export function totalsFromHistory(
  history: PriceHistoryRow[],
): Array<{ date: string; totalEur: number }> {
  const byDate = new Map<string, number>();
  for (const row of history) {
    byDate.set(row.date, row.totalEur);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, totalEur]) => ({ date, totalEur }));
}
