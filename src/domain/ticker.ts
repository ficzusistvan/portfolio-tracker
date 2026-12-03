import { groupSectionKey } from "./groups";
import { compareNames } from "./sort";
import type { Holding, HoldingLot } from "./types";

const TARGET_TOLERANCE = 0.01;

export interface TargetRow {
  targetPercent: number;
  ticker?: string;
  name?: string;
  component?: string;
  group?: string;
}

interface RowId {
  key: string;
  label: string;
}

/** Stable identity for allocation. A ticker is one position; a blank ticker stays its own component. */
export function rowIdentity(row: TargetRow, index = 0): RowId {
  if (
    row.ticker === undefined &&
    row.name === undefined &&
    row.component === undefined
  ) {
    return { key: `row:${index}`, label: `row ${index + 1}` };
  }
  const ticker = (row.ticker ?? "").trim();
  if (ticker) {
    return { key: `ticker:${ticker.toLocaleLowerCase()}`, label: ticker };
  }
  const name = (row.name ?? row.component ?? "").trim();
  return {
    key: `name:${name.toLocaleLowerCase()}`,
    label: name || `row ${index + 1}`,
  };
}

export function sameTarget(a: number, b: number): boolean {
  return Math.abs(a - b) <= TARGET_TOLERANCE;
}

export interface TargetInspection {
  sum: number;
  conflict: string | null;
}

/**
 * One target per ticker. Rows that share a ticker count once.
 * Different targets on the same ticker are a conflict, not two weights.
 * Negative or non-finite targets are rejected.
 */
export function inspectTargets(rows: readonly TargetRow[]): TargetInspection {
  const seen = new Map<string, { label: string; target: number; others: number[] }>();
  const invalid: string[] = [];

  rows.forEach((row, index) => {
    const { key, label } = rowIdentity(row, index);
    if (!Number.isFinite(row.targetPercent) || row.targetPercent < 0) {
      invalid.push(
        `${label} has an invalid target (${row.targetPercent}%). Targets must be 0% or higher.`,
      );
      return;
    }
    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, { label, target: row.targetPercent, others: [] });
      return;
    }
    if (!sameTarget(existing.target, row.targetPercent)) {
      existing.others.push(row.targetPercent);
    }
  });

  const conflicts: string[] = [...invalid];
  let sum = 0;
  for (const entry of seen.values()) {
    sum += entry.target;
    if (entry.others.length > 0) {
      const listed = [entry.target, ...entry.others]
        .map((target) => `${target}%`)
        .join(" and ");
      conflicts.push(
        `${entry.label} is listed more than once with different targets (${listed}). Use the same target for that ticker.`,
      );
    }
  }

  return { sum, conflict: conflicts.length > 0 ? conflicts.join(" ") : null };
}

/** First row of each ticker, so group totals do not count a shared target twice. */
export function dedupeByTicker<T extends TargetRow>(rows: readonly T[]): T[] {
  const seen = new Set<string>();
  const unique: T[] = [];
  rows.forEach((row, index) => {
    const { key } = rowIdentity(row, index);
    if (seen.has(key)) return;
    seen.add(key);
    unique.push(row);
  });
  return unique;
}

/** Tickers whose components do not all sit in the same group. */
export function tickersInSeveralGroups(rows: readonly TargetRow[]): string[] {
  const groups = new Map<string, { label: string; keys: Set<string> }>();
  rows.forEach((row, index) => {
    const { key, label } = rowIdentity(row, index);
    if (!key.startsWith("ticker:")) return;
    const bucket = groups.get(key) ?? { label, keys: new Set<string>() };
    bucket.keys.add(groupSectionKey(row.group));
    groups.set(key, bucket);
  });
  return [...groups.values()]
    .filter((bucket) => bucket.keys.size > 1)
    .map((bucket) => bucket.label);
}

function lotFrom(holding: Holding): HoldingLot {
  return {
    component: holding.component,
    broker: holding.broker,
    units: holding.units,
    valueEur: holding.valueEur,
  };
}

function chooseVenue(
  holdings: Holding[],
  preferredComponent?: string,
): Holding {
  if (preferredComponent) {
    const wanted = preferredComponent.trim().toLocaleLowerCase();
    const matched = holdings.find(
      (holding) => holding.component.trim().toLocaleLowerCase() === wanted,
    );
    if (matched) return matched;
  }
  return [...holdings].sort((a, b) => {
    if (b.valueEur !== a.valueEur) return b.valueEur - a.valueEur;
    const aHasPrice = a.priceEur > 0 ? 1 : 0;
    const bHasPrice = b.priceEur > 0 ? 1 : 0;
    if (bHasPrice !== aHasPrice) return bHasPrice - aHasPrice;
    const aFrac = a.fractional ? 1 : 0;
    const bFrac = b.fractional ? 1 : 0;
    if (bFrac !== aFrac) return bFrac - aFrac;
    return compareNames(a.component, b.component);
  })[0];
}

/**
 * Collapse broker lots that share a ticker into one position.
 * The buy is assigned to the preferred venue (if provided) or the largest lot.
 * A blank ticker is left alone. Throws when the same ticker has two different targets.
 */
export function aggregateByTicker(
  holdings: readonly Holding[],
  preferredVenues?: Record<string, string>,
): Holding[] {
  const groups = new Map<string, Holding[]>();
  const order: string[] = [];
  const normalizedPreferences = new Map<string, string>();
  if (preferredVenues) {
    for (const [ticker, componentName] of Object.entries(preferredVenues)) {
      const key = ticker.trim().toLocaleLowerCase();
      if (key && componentName.trim()) {
        normalizedPreferences.set(key, componentName.trim());
      }
    }
  }

  holdings.forEach((holding, index) => {
    const { key } = rowIdentity(
      {
        ticker: holding.ticker,
        name: holding.component,
        targetPercent: holding.targetPercent,
      },
      index,
    );
    if (!groups.has(key)) order.push(key);
    groups.set(key, [...(groups.get(key) ?? []), holding]);
  });

  return order.map((key) => {
    const lots = groups.get(key) ?? [];
    if (lots.length === 1) {
      const only = lots[0];
      return {
        ...only,
        alsoHeldAt: only.alsoHeldAt ?? [],
        lots: only.lots?.length ? only.lots : [lotFrom(only)],
      };
    }

    const inspection = inspectTargets(
      lots.map((lot) => ({
        ticker: lot.ticker,
        name: lot.component,
        targetPercent: lot.targetPercent,
      })),
    );
    if (inspection.conflict) {
      throw new Error(inspection.conflict);
    }

    // Resolve a shared price first so lots whose own quote failed are still
    // valued consistently using the ticker's valid price.
    const pricedLots = lots.filter((lot) => lot.priceEur > 0);
    const sharedPrice =
      pricedLots.length > 0
        ? chooseVenue(pricedLots).priceEur
        : 0;

    const normalizedLots = lots.map((lot) => {
      if (lot.priceEur > 0 || sharedPrice <= 0) return lot;
      const valueEur = lot.units * sharedPrice;
      return {
        ...lot,
        priceEur: sharedPrice,
        valueEur,
        lots: lot.lots?.length
          ? lot.lots.map((entry) => ({
              ...entry,
              valueEur: entry.units * sharedPrice,
            }))
          : [{ ...lotFrom(lot), valueEur }],
      };
    });

    const tickerKey = normalizedLots[0].ticker.trim().toLocaleLowerCase();
    const preferred = tickerKey ? normalizedPreferences.get(tickerKey) : undefined;
    const venue = chooseVenue(normalizedLots, preferred);
    const price = venue.priceEur > 0 ? venue.priceEur : sharedPrice;
    const groupKeys = new Set(normalizedLots.map((lot) => groupSectionKey(lot.group)));
    const combinedLots = normalizedLots.flatMap((lot) =>
      lot.lots?.length ? lot.lots : [lotFrom(lot)],
    );
    const others = normalizedLots
      .filter((lot) => lot.component !== venue.component)
      .map((lot) => lot.component)
      .sort(compareNames);

    return {
      component: venue.component,
      units: normalizedLots.reduce((sum, lot) => sum + lot.units, 0),
      priceEur: price,
      valueEur: normalizedLots.reduce((sum, lot) => sum + lot.valueEur, 0),
      targetPercent: venue.targetPercent,
      fractional: venue.fractional,
      type: venue.type,
      group: groupKeys.size === 1 ? venue.group : "",
      ticker: venue.ticker,
      broker: venue.broker,
      alsoHeldAt: others,
      lots: combinedLots,
    };
  });
}
