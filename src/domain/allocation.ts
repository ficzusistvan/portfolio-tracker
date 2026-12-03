import type { AllocationRow, Holding } from "./types";
import { totalValueEur } from "./holdings";

export function buildAllocation(holdings: Holding[]): AllocationRow[] {
  const total = totalValueEur(holdings);

  return holdings.map((h) => {
    const currentPercent = total > 0 ? (h.valueEur / total) * 100 : 0;
    const targetValueAtCurrent = total * (h.targetPercent / 100);
    const eurToTarget = targetValueAtCurrent - h.valueEur;
    const diffPp = currentPercent - h.targetPercent;

    return {
      component: h.component,
      group: h.group,
      ticker: h.ticker,
      alsoHeldAt: h.alsoHeldAt,
      lots: h.lots,
      units: h.units,
      priceEur: h.priceEur,
      valueEur: h.valueEur,
      currentPercent,
      targetPercent: h.targetPercent,
      diffPp,
      eurToTarget,
      underTarget: diffPp < -0.01,
      overTarget: diffPp > 0.01,
    };
  });
}
