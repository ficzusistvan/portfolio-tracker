import { applyBitcoinBoost, type AmountMap } from "./bitcoin-boost";
import { totalValueEur } from "./holdings";
import { sortByName } from "./sort";
import { assertTargetsSumTo100 } from "./targets";
import { aggregateByTicker } from "./ticker";
import type {
  BitcoinBoostInput,
  BuyPlanLine,
  Holding,
  RebalancePlan,
} from "./types";

export interface RebalanceOptions {
  depositEur: number;
  minOrderEur?: number;
  /** Optional Bitcoin boost applied after the gap split. */
  bitcoinBoost?: BitcoinBoostInput;
}

/**
 * Deposit-only rebalance: never sells.
 *
 * new_total = current_total + deposit
 * target_value[i] = target%[i] * new_total
 * gap[i] = max(0, target_value[i] - current_value[i])
 *
 * If sum(gaps) >= deposit: split deposit proportional to gaps.
 * If sum(gaps) < deposit: fill gaps, then split remainder by target %.
 *
 * Then optional Bitcoin boost, min-order redistribution, unit rounding.
 */
export function calculateRebalance(
  holdings: Holding[],
  options: RebalanceOptions,
): RebalancePlan {
  const positions = aggregateByTicker(holdings);
  assertTargetsSumTo100(
    positions.map((h) => ({
      targetPercent: h.targetPercent,
      ticker: h.ticker,
      name: h.component,
    })),
  );

  const depositEur = Math.max(0, options.depositEur);
  const minOrderEur = options.minOrderEur ?? 0;
  const currentTotalEur = totalValueEur(holdings);
  const newTotalEur = currentTotalEur + depositEur;

  let amounts = allocateDeposit(positions, depositEur, newTotalEur);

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

  const { amounts: afterMin, skipped } = applyMinOrder(amounts, minOrderEur);
  const { lines, leftoverEur } = roundToUnits(
    positions,
    afterMin,
    newTotalEur,
    skipped,
  );

  return {
    depositEur,
    currentTotalEur,
    newTotalEur,
    lines: sortByName(lines, (line) => line.component),
    leftoverEur,
    bitcoinBoost: bitcoinBoostInfo,
  };
}

/** Gap-based deposit split (no rounding, no min-order). */
export function allocateDeposit(
  holdings: Holding[],
  depositEur: number,
  newTotalEur: number,
): AmountMap {
  const amounts: AmountMap = {};
  if (holdings.length === 0 || depositEur <= 0) {
    for (const h of holdings) {
      amounts[h.component] = 0;
    }
    return amounts;
  }

  const gaps: AmountMap = {};
  let gapSum = 0;

  for (const h of holdings) {
    const targetValue = (h.targetPercent / 100) * newTotalEur;
    const gap = Math.max(0, targetValue - h.valueEur);
    gaps[h.component] = gap;
    gapSum += gap;
  }

  const targetWeightSum = holdings.reduce((s, h) => s + h.targetPercent, 0);

  if (gapSum >= depositEur && gapSum > 0) {
    for (const h of holdings) {
      amounts[h.component] = depositEur * (gaps[h.component] / gapSum);
    }
  } else {
    // gapSum < deposit (defensive: e.g. targets sum under 100%), or no gaps.
    // Fill gaps first, then split remainder by target weights.
    const remainder = depositEur - gapSum;
    for (const h of holdings) {
      const weight =
        targetWeightSum > 0 ? h.targetPercent / targetWeightSum : 0;
      amounts[h.component] = gaps[h.component] + remainder * weight;
    }
  }

  return amounts;
}

/**
 * Skip orders below minOrderEur and give that money to the largest remaining order.
 */
export function applyMinOrder(
  amounts: AmountMap,
  minOrderEur: number,
): { amounts: AmountMap; skipped: Set<string> } {
  const skipped = new Set<string>();
  if (minOrderEur <= 0) {
    return { amounts: { ...amounts }, skipped };
  }

  const next: AmountMap = { ...amounts };
  let pool = 0;

  for (const [name, amount] of Object.entries(next)) {
    if (amount > 0 && amount < minOrderEur) {
      pool += amount;
      next[name] = 0;
      skipped.add(name);
    }
  }

  if (pool <= 0) {
    return { amounts: next, skipped };
  }

  let bestName: string | null = null;
  let bestAmount = -1;
  for (const [name, amount] of Object.entries(next)) {
    if (skipped.has(name)) continue;
    if (amount > bestAmount) {
      bestAmount = amount;
      bestName = name;
    }
  }

  if (bestName === null) {
    let fallback: string | null = null;
    let fallbackOrig = -1;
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

function roundToUnits(
  holdings: Holding[],
  amounts: AmountMap,
  newTotalEur: number,
  skipped: Set<string>,
): { lines: BuyPlanLine[]; leftoverEur: number } {
  const lines: BuyPlanLine[] = [];
  let leftoverEur = 0;

  for (const h of holdings) {
    const amount = amounts[h.component] ?? 0;
    const price = h.priceEur;
    let units = 0;
    let spent = 0;

    if (amount <= 0 || price <= 0) {
      leftoverEur += Math.max(0, amount);
    } else if (h.fractional) {
      units = amount / price;
      spent = amount;
    } else {
      units = Math.floor(amount / price);
      spent = units * price;
      leftoverEur += amount - spent;
    }

    const resultingValue = h.valueEur + spent;
    const resultingPercent =
      newTotalEur > 0 ? (resultingValue / newTotalEur) * 100 : 0;

    lines.push({
      component: h.component,
      ticker: h.ticker,
      alsoHeldAt: h.alsoHeldAt,
      amountEur: spent,
      units,
      priceEur: price,
      resultingPercent,
      targetPercent: h.targetPercent,
      skippedForMinOrder: skipped.has(h.component),
    });
  }

  return { lines, leftoverEur };
}

/** Format a plan as plain text for clipboard. */
export function formatPlanAsText(plan: RebalancePlan): string {
  const rows = plan.lines
    .filter((l) => l.amountEur > 0 || l.units > 0)
    .map(
      (l) => {
        const shared =
          l.alsoHeldAt.length > 0
            ? ` (also held as ${l.alsoHeldAt.join(", ")})`
            : "";
        return `${l.component}: €${l.amountEur.toFixed(2)} ≈ ${formatUnits(l.units)} units @ €${l.priceEur.toFixed(2)} → ${l.resultingPercent.toFixed(1)}% (target ${l.targetPercent}%)${shared}`;
      },
    );
  const lines = [
    `Deposit: €${plan.depositEur.toFixed(2)}`,
    `Current total: €${plan.currentTotalEur.toFixed(2)}`,
    `New total: €${plan.newTotalEur.toFixed(2)}`,
    "",
    ...rows,
  ];
  if (plan.leftoverEur > 0.005) {
    lines.push("", `Leftover cash: €${plan.leftoverEur.toFixed(2)}`);
  }
  if (plan.bitcoinBoost?.applied) {
    const b = plan.bitcoinBoost;
    lines.push(
      "",
      `Bitcoin boost: ${b.multiplier}x (price €${b.price.toFixed(2)} vs 200DMA €${b.average200d.toFixed(2)}, ${(b.discountFraction * 100).toFixed(1)}% below)`,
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
  const header =
    "component,amount_eur,units,price_eur,resulting_percent,target_percent";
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
