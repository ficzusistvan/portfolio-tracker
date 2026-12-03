import { formatMoney } from "@/src/lib/format";
import { applyBitcoinBoost, type AmountMap } from "./bitcoin-boost";
import { totalValueEur } from "./holdings";
import { sortByName } from "./sort";
import { assertTargetsSumTo100, assertValidComponentNames } from "./targets";
import { aggregateByTicker } from "./ticker";
import type {
  BitcoinBoostInput,
  BuyPlanLine,
  Holding,
  RebalancePlan,
} from "./types";

const EPSILON = 1e-9;

export interface RebalanceOptions {
  depositEur: number;
  minOrderEur?: number;
  /** Optional Bitcoin boost applied after the deposit split. */
  bitcoinBoost?: BitcoinBoostInput;
  /** Optional preferred buy component per ticker (ticker -> component name). */
  preferredVenues?: Record<string, string>;
  /** Portfolio base currency code for display/export (defaults to EUR). */
  baseCurrency?: string;
}

/**
 * Deposit-only rebalance: never sells.
 *
 * Uses iterative water-filling: freeze any asset that is already overweight
 * relative to the remaining active set, re-normalize targets for the unfrozen
 * assets, and repeat until every unfrozen asset has a non-negative buy.
 *
 * Then applies optional Bitcoin boost, min-order filtering, whole-share unit
 * rounding with leftover redistribution, and computes resulting weights against
 * actual invested portfolio value.
 */
export function calculateRebalance(
  holdings: Holding[],
  options: RebalanceOptions,
): RebalancePlan {
  if (!Number.isFinite(options.depositEur) || options.depositEur < 0) {
    throw new Error("Deposit must be a non-negative number.");
  }
  const minOrderEur = options.minOrderEur ?? 0;
  if (!Number.isFinite(minOrderEur) || minOrderEur < 0) {
    throw new Error("Minimum order size must be a non-negative number.");
  }

  assertValidComponentNames(holdings);
  const positions = aggregateByTicker(holdings, options.preferredVenues);
  assertValidComponentNames(positions);
  assertTargetsSumTo100(
    positions.map((h) => ({
      targetPercent: h.targetPercent,
      ticker: h.ticker,
      name: h.component,
    })),
  );

  for (const pos of positions) {
    if (!Number.isFinite(pos.units) || pos.units < -EPSILON || !Number.isFinite(pos.valueEur) || pos.valueEur < -EPSILON) {
      throw new Error(
        `Negative holding balance for ${pos.component} (${pos.units} units). Fix Transactions before rebalancing.`,
      );
    }
    if ((pos.targetPercent > 0 || pos.units > EPSILON) && (!Number.isFinite(pos.priceEur) || pos.priceEur <= 0)) {
      throw new Error(
        `Missing price for ${pos.component}. Refresh prices or enter a manual price before rebalancing.`,
      );
    }
  }

  const depositEur = options.depositEur;
  const currentTotalEur = totalValueEur(positions);
  const targetTotalEur = currentTotalEur + depositEur;

  let amounts = allocateDeposit(positions, depositEur, targetTotalEur);

  let bitcoinBoostInfo = null;
  if (options.bitcoinBoost) {
    const boosted = applyBitcoinBoost(
      amounts,
      depositEur,
      options.bitcoinBoost,
    );
    amounts = boosted.amounts;
    bitcoinBoostInfo = boosted.info;
  }

  const { amounts: afterMin, skipped } = applyMinOrderBalanced(
    positions,
    amounts,
    depositEur,
    minOrderEur,
    Boolean(bitcoinBoostInfo?.applied),
  );
  const { lines, leftoverEur, investedTotalEur } = roundToUnits(
    positions,
    afterMin,
    currentTotalEur,
    depositEur,
    targetTotalEur,
    minOrderEur,
    skipped,
  );

  return {
    depositEur,
    currentTotalEur,
    newTotalEur: investedTotalEur,
    lines: sortByName(lines, (line) => line.component),
    leftoverEur,
    bitcoinBoost: bitcoinBoostInfo,
    baseCurrency: (options.baseCurrency ?? "EUR").trim().toUpperCase() || "EUR",
  };
}

/**
 * Water-filling deposit split (no rounding, no min-order).
 * Never allocates new cash to assets that are already overweight relative to
 * the remaining active holdings.
 */
export function allocateDeposit(
  holdings: Holding[],
  depositEur: number,
  newTotalEur?: number,
): AmountMap {
  void newTotalEur;
  const amounts: AmountMap = {};
  for (const h of holdings) {
    amounts[h.component] = 0;
  }
  if (holdings.length === 0 || !Number.isFinite(depositEur) || depositEur <= 0) {
    return amounts;
  }

  let active = holdings.filter((h) => h.targetPercent > 0);

  while (active.length > 0) {
    const weightSum = active.reduce((sum, h) => sum + h.targetPercent, 0);
    if (weightSum <= 0) break;

    const activeValueSum = active.reduce((sum, h) => sum + h.valueEur, 0);
    const activePool = activeValueSum + depositEur;

    const overweight = new Set<string>();
    const proposed = new Map<string, number>();

    for (const h of active) {
      const achievableTarget = (h.targetPercent / weightSum) * activePool;
      const buy = achievableTarget - h.valueEur;
      if (buy < -EPSILON) {
        overweight.add(h.component);
      } else {
        proposed.set(h.component, Math.max(0, buy));
      }
    }

    if (overweight.size === 0) {
      for (const h of active) {
        amounts[h.component] = proposed.get(h.component) ?? 0;
      }
      return amounts;
    }

    active = active.filter((h) => !overweight.has(h.component));
  }

  return amounts;
}

/**
 * Skip orders below minOrderEur and redistribute that money to the largest
 * positive remaining order (never to overweight/€0 components).
 * If every positive order is below minOrderEur, consolidates into the largest
 * original order only when the pooled cash meets minOrderEur.
 */
export function applyMinOrder(
  amounts: AmountMap,
  minOrderEur: number,
): { amounts: AmountMap; skipped: Set<string> } {
  const skipped = new Set<string>();
  if (!Number.isFinite(minOrderEur) || minOrderEur <= 0) {
    return { amounts: { ...amounts }, skipped };
  }

  const next: AmountMap = { ...amounts };
  let pool = 0;

  for (const [name, amount] of Object.entries(next)) {
    if (amount > 0 && amount + EPSILON < minOrderEur) {
      pool += amount;
      next[name] = 0;
      skipped.add(name);
    }
  }

  if (pool <= 0) {
    return { amounts: next, skipped };
  }

  let bestName: string | null = null;
  let bestAmount = 0;
  for (const [name, amount] of Object.entries(next)) {
    if (skipped.has(name)) continue;
    if (amount > bestAmount) {
      bestAmount = amount;
      bestName = name;
    }
  }

  if (bestName === null) {
    if (pool + EPSILON < minOrderEur) {
      return { amounts: next, skipped };
    }
    let fallback: string | null = null;
    let fallbackOrig = 0;
    for (const name of skipped) {
      const orig = amounts[name] ?? 0;
      if (orig > fallbackOrig) {
        fallbackOrig = orig;
        fallback = name;
      }
    }
    if (fallback) {
      next[fallback] = pool;
      skipped.delete(fallback);
    }
    return { amounts: next, skipped };
  }

  next[bestName] = (next[bestName] ?? 0) + pool;
  return { amounts: next, skipped };
}

/**
 * Min-order filtering for calculateRebalance: skips orders below minOrderEur
 * and redistributes the pooled cash across all remaining positive orders
 * (via water-filling when unboosted, or proportionally when Bitcoin boost is
 * active) instead of dumping the entire pool onto a single component.
 */
function applyMinOrderBalanced(
  positions: Holding[],
  amounts: AmountMap,
  depositEur: number,
  minOrderEur: number,
  boostApplied: boolean,
): { amounts: AmountMap; skipped: Set<string> } {
  const skipped = new Set<string>();
  if (!Number.isFinite(minOrderEur) || minOrderEur <= 0) {
    return { amounts: { ...amounts }, skipped };
  }

  const next: AmountMap = { ...amounts };
  let pool = 0;

  for (const [name, amount] of Object.entries(next)) {
    if (amount > 0 && amount + EPSILON < minOrderEur) {
      pool += amount;
      next[name] = 0;
      skipped.add(name);
    }
  }

  if (pool <= EPSILON) {
    return { amounts: next, skipped };
  }

  const remaining = positions.filter(
    (p) => !skipped.has(p.component) && (next[p.component] ?? 0) > EPSILON,
  );

  if (remaining.length === 0) {
    if (pool + EPSILON < minOrderEur) {
      return { amounts: next, skipped };
    }
    let fallback: string | null = null;
    let fallbackOrig = 0;
    for (const name of skipped) {
      const orig = amounts[name] ?? 0;
      if (orig > fallbackOrig) {
        fallbackOrig = orig;
        fallback = name;
      }
    }
    if (fallback) {
      next[fallback] = pool;
      skipped.delete(fallback);
    }
    return { amounts: next, skipped };
  }

  if (boostApplied) {
    const remainingSum = remaining.reduce(
      (sum, p) => sum + (next[p.component] ?? 0),
      0,
    );
    for (const p of remaining) {
      next[p.component] =
        (next[p.component] ?? 0) + pool * ((next[p.component] ?? 0) / remainingSum);
    }
    return { amounts: next, skipped };
  }

  // Re-run water-filling over the remaining eligible positions so redistributed
  // cash moves all remaining underweight holdings evenly toward their targets.
  const reallocated = allocateDeposit(remaining, depositEur);
  for (const p of positions) {
    next[p.component] = reallocated[p.component] ?? 0;
  }
  return { amounts: next, skipped };
}

function roundToUnits(
  holdings: Holding[],
  amounts: AmountMap,
  currentTotalEur: number,
  depositEur: number,
  targetTotalEur: number,
  minOrderEur: number,
  skippedInput: Set<string>,
): { lines: BuyPlanLine[]; leftoverEur: number; investedTotalEur: number } {
  const skipped = new Set(skippedInput);
  const unitsByName = new Map<string, number>();
  const spentByName = new Map<string, number>();

  for (const h of holdings) {
    const amount = amounts[h.component] ?? 0;
    const price = h.priceEur;
    let units = 0;
    let spent = 0;

    if (amount > 0 && price > 0) {
      if (h.fractional) {
        if (minOrderEur > 0 && amount + EPSILON < minOrderEur) {
          skipped.add(h.component);
        } else {
          units = amount / price;
          spent = amount;
        }
      } else {
        const wholeUnits = Math.floor(amount / price + EPSILON);
        const wholeSpent = wholeUnits * price;
        if (minOrderEur > 0 && wholeSpent + EPSILON < minOrderEur) {
          if (wholeUnits > 0) {
            skipped.add(h.component);
          }
        } else {
          units = wholeUnits;
          spent = wholeSpent;
        }
      }
    }

    unitsByName.set(h.component, units);
    spentByName.set(h.component, spent);
  }

  let totalSpent = [...spentByName.values()].reduce((sum, v) => sum + v, 0);
  let remainingCash = Math.max(0, depositEur - totalSpent);

  // Redistribute cash left over from whole-share flooring or post-rounding
  // min-order skips to underweight eligible holdings without overshooting.
  while (remainingCash > EPSILON) {
    let bestWhole: { holding: Holding; addUnits: number; addCost: number; deficit: number } | null = null;

    for (const h of holdings) {
      if (h.fractional || h.targetPercent <= 0 || h.priceEur <= 0) continue;
      const spent = spentByName.get(h.component) ?? 0;
      const targetValue = (h.targetPercent / 100) * targetTotalEur;
      const deficit = targetValue - (h.valueEur + spent);
      const minUnits =
        spent > 0 || minOrderEur <= 0
          ? 1
          : Math.max(1, Math.ceil((minOrderEur - EPSILON) / h.priceEur));
      const addCost = minUnits * h.priceEur;

      if (addCost > remainingCash + EPSILON) continue;
      if (deficit <= addCost / 2 + EPSILON) continue;

      if (
        !bestWhole ||
        deficit > bestWhole.deficit + EPSILON ||
        (Math.abs(deficit - bestWhole.deficit) <= EPSILON &&
          h.component.localeCompare(bestWhole.holding.component) < 0)
      ) {
        bestWhole = { holding: h, addUnits: minUnits, addCost, deficit };
      }
    }

    if (bestWhole) {
      const name = bestWhole.holding.component;
      const nextUnits = (unitsByName.get(name) ?? 0) + bestWhole.addUnits;
      const nextSpent = (spentByName.get(name) ?? 0) + bestWhole.addCost;
      unitsByName.set(name, nextUnits);
      spentByName.set(name, nextSpent);
      skipped.delete(name);
      totalSpent += bestWhole.addCost;
      remainingCash = Math.max(0, depositEur - totalSpent);
      continue;
    }

    let bestFractional: { holding: Holding; addAmount: number; deficit: number } | null = null;

    for (const h of holdings) {
      if (!h.fractional || h.targetPercent <= 0 || h.priceEur <= 0) continue;
      const spent = spentByName.get(h.component) ?? 0;
      const targetValue = (h.targetPercent / 100) * targetTotalEur;
      const deficit = targetValue - (h.valueEur + spent);
      if (deficit <= EPSILON) continue;

      const addAmount = Math.min(remainingCash, deficit);
      if (spent <= EPSILON && minOrderEur > 0 && addAmount + EPSILON < minOrderEur) {
        continue;
      }

      if (
        !bestFractional ||
        deficit > bestFractional.deficit + EPSILON ||
        (Math.abs(deficit - bestFractional.deficit) <= EPSILON &&
          h.component.localeCompare(bestFractional.holding.component) < 0)
      ) {
        bestFractional = { holding: h, addAmount, deficit };
      }
    }

    if (bestFractional) {
      const name = bestFractional.holding.component;
      const nextSpent = (spentByName.get(name) ?? 0) + bestFractional.addAmount;
      const nextUnits = nextSpent / bestFractional.holding.priceEur;
      unitsByName.set(name, nextUnits);
      spentByName.set(name, nextSpent);
      skipped.delete(name);
      totalSpent += bestFractional.addAmount;
      remainingCash = Math.max(0, depositEur - totalSpent);
      continue;
    }

    break;
  }

  const leftoverEur = remainingCash < EPSILON ? 0 : remainingCash;
  const investedTotalEur = currentTotalEur + totalSpent;

  const lines: BuyPlanLine[] = holdings.map((h) => {
    const spent = spentByName.get(h.component) ?? 0;
    const units = unitsByName.get(h.component) ?? 0;
    const resultingValue = h.valueEur + spent;
    const resultingPercent =
      investedTotalEur > 0 ? (resultingValue / investedTotalEur) * 100 : 0;

    return {
      component: h.component,
      ticker: h.ticker,
      alsoHeldAt: h.alsoHeldAt,
      amountEur: spent,
      units,
      priceEur: h.priceEur,
      resultingPercent,
      targetPercent: h.targetPercent,
      skippedForMinOrder: spent <= EPSILON && skipped.has(h.component),
    };
  });

  return { lines, leftoverEur, investedTotalEur };
}

/** Format a plan as plain text for clipboard. */
export function formatPlanAsText(plan: RebalancePlan): string {
  const currency = (plan.baseCurrency ?? "EUR").trim().toUpperCase() || "EUR";
  const money = (value: number) => formatMoney(value, currency);
  const rows = plan.lines
    .filter((l) => l.amountEur > 0 || l.units > 0)
    .map((l) => {
      const shared =
        l.alsoHeldAt.length > 0
          ? ` (also held as ${l.alsoHeldAt.join(", ")})`
          : "";
      return `${l.component}: ${money(l.amountEur)} ≈ ${formatUnits(l.units)} units @ ${money(l.priceEur)} → ${l.resultingPercent.toFixed(1)}% (target ${l.targetPercent}%)${shared}`;
    });
  const lines = [
    `Deposit: ${money(plan.depositEur)}`,
    `Current total: ${money(plan.currentTotalEur)}`,
    `New total: ${money(plan.newTotalEur)}`,
    "",
    ...rows,
  ];
  if (plan.leftoverEur > 0.005) {
    lines.push("", `Leftover cash: ${money(plan.leftoverEur)}`);
  }
  if (plan.bitcoinBoost?.applied) {
    const b = plan.bitcoinBoost;
    lines.push(
      "",
      `Bitcoin boost: ${b.multiplier}x (price ${money(b.price)} vs 200DMA ${money(b.average200d)}, ${(b.discountFraction * 100).toFixed(1)}% below)`,
    );
  }
  return lines.join("\n");
}

function formatUnits(units: number): string {
  if (Number.isInteger(units)) return String(units);
  return units.toFixed(8).replace(/\.?0+$/, "");
}

/** Flatten plan lines to CSV. */
export function formatPlanAsCsv(plan: RebalancePlan): string {
  const code = ((plan.baseCurrency ?? "EUR").trim().toLowerCase() || "eur").replace(
    /[^a-z0-9]/g,
    "",
  );
  const header = `component,amount_${code},units,price_${code},resulting_percent,target_percent`;
  const rows = plan.lines.map(
    (l) =>
      `${csvEscape(l.component)},${l.amountEur.toFixed(2)},${l.units},${l.priceEur.toFixed(4)},${l.resultingPercent.toFixed(4)},${l.targetPercent}`,
  );
  return [header, ...rows].join("\n");
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
