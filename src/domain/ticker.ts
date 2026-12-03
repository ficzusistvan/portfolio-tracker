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
 */
export function inspectTargets(rows: readonly TargetRow[]): TargetInspection {
  const seen = new Map<string, { label: string; target: number; others: number[] }>();

  rows.forEach((row, index) => {
    const { key, label } = rowIdentity(row, index);
    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, { label, target: row.targetPercent, others: [] });
      return;
    }
    if (!sameTarget(existing.target, row.targetPercent)) {
      existing.others.push(row.targetPercent);
    }
  });

  const conflicts: string[] = [];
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

function chooseVenue(holdings: Holding[]): Holding {
  return [...holdings].sort((a, b) => {
    if (b.valueEur !== a.valueEur) return b.valueEur - a.valueEur;
    return compareNames(a.component, b.component);
  })[0];
}

/**
 * Collapse broker lots that share a ticker into one position.
 * The buy is assigned to the largest lot. A blank ticker is left alone.
 * Throws when the same ticker has two different targets.
 */
export function aggregateByTicker(holdings: readonly Holding[]): Holding[] {
  const groups = new Map<string, Holding[]>();
  const order: string[] = [];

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

    const venue = chooseVenue(lots);
    const price =
      venue.priceEur > 0
        ? venue.priceEur
        : (lots.find((lot) => lot.priceEur > 0)?.priceEur ?? 0);
    const groupKeys = new Set(lots.map((lot) => groupSectionKey(lot.group)));
    const combinedLots = lots.flatMap((lot) =>
      lot.lots?.length ? lot.lots : [lotFrom(lot)],
    );
    const others = lots
      .filter((lot) => lot.component !== venue.component)
      .map((lot) => lot.component)
      .sort(compareNames);

    return {
      component: venue.component,
      units: lots.reduce((sum, lot) => sum + lot.units, 0),
      priceEur: price,
      valueEur: lots.reduce((sum, lot) => sum + lot.valueEur, 0),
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
