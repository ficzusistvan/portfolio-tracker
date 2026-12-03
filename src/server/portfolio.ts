import { buildAllocation } from "@/src/domain/allocation";
import { aggregateByTicker } from "@/src/domain/ticker";
import { buildGroupAllocation, type GroupAllocation } from "@/src/domain/groups";
import {
  buildHoldings,
  findOrphanedTransactionComponents,
  totalValueEur,
} from "@/src/domain/holdings";
import { sortByName } from "@/src/domain/sort";
import {
  targetConflict,
  targetsSumTo100,
  validateComponentNames,
} from "@/src/domain/targets";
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
  targetError: string | null;
  orphanedTransactions: string[];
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
  const nameError = validateComponentNames(namedComponents);
  const conflict = targetConflict(namedComponents);
  const targetError = nameError ?? conflict;

  // Avoid crashing /api/portfolio when a sheet edit creates a target conflict,
  // so the user can still open /components and fix the configuration.
  const positions = conflict ? holdings : aggregateByTicker(holdings);
  const allocation = buildAllocation(positions);
  const orphanedTransactions = findOrphanedTransactionComponents(
    namedComponents,
    transactions,
  );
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
    totalValueEur: totalValueEur(positions),
    targetsValid: !nameError && targetsSumTo100(namedComponents),
    targetError,
    orphanedTransactions,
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
