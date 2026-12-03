import { normalizeGroupName } from "./groups";
import type { Component, Holding, PriceQuote, Transaction } from "./types";

/** Units owned per component = sum of transaction units. */
export function unitsByComponent(transactions: Transaction[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const tx of transactions) {
    map.set(tx.component, (map.get(tx.component) ?? 0) + tx.units);
  }
  return map;
}

export function buildHoldings(
  components: Component[],
  transactions: Transaction[],
  prices: PriceQuote[],
): Holding[] {
  const units = unitsByComponent(transactions);
  const priceByName = new Map(prices.map((p) => [p.component, p]));

  return components.map((c) => {
    const u = units.get(c.name) ?? 0;
    const quote = priceByName.get(c.name);
    const priceEur = quote?.priceEur ?? 0;
    return {
      component: c.name,
      units: u,
      priceEur,
      valueEur: u * priceEur,
      targetPercent: c.targetPercent,
      fractional: c.fractional,
      type: c.type,
      group: normalizeGroupName(c.group),
      ticker: c.ticker.trim(),
      broker: c.broker,
      alsoHeldAt: [],
      lots: [
        {
          component: c.name,
          broker: c.broker,
          units: u,
          valueEur: u * priceEur,
        },
      ],
    };
  });
}

export function totalValueEur(holdings: Pick<Holding, "valueEur">[]): number {
  return holdings.reduce((sum, h) => sum + h.valueEur, 0);
}

/**
 * Returns sorted distinct component names referenced in transactions that do not
 * match any current component (e.g. after a component rename or typo).
 */
export function findOrphanedTransactionComponents(
  components: readonly Pick<Component, "name">[],
  transactions: readonly Pick<Transaction, "component" | "units">[],
): string[] {
  const known = new Set(components.map((c) => c.name));
  const units = unitsByComponent(transactions as Transaction[]);
  const orphaned: string[] = [];
  for (const [name, qty] of units.entries()) {
    if (!known.has(name) && Math.abs(qty) > 1e-12) {
      orphaned.push(name);
    }
  }
  return orphaned.sort((a, b) => a.localeCompare(b));
}
