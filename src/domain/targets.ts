import type { Component } from "./types";

const TARGET_SUM_TOLERANCE = 0.01;

export function sumTargetPercents(components: Pick<Component, "targetPercent">[]): number {
  return components.reduce((sum, c) => sum + c.targetPercent, 0);
}

export function targetsSumTo100(
  components: Pick<Component, "targetPercent">[],
  tolerance = TARGET_SUM_TOLERANCE,
): boolean {
  return Math.abs(sumTargetPercents(components) - 100) <= tolerance;
}

export function assertTargetsSumTo100(
  components: Pick<Component, "targetPercent">[],
): void {
  const sum = sumTargetPercents(components);
  if (Math.abs(sum - 100) > TARGET_SUM_TOLERANCE) {
    throw new Error(
      `Target percents must sum to 100% (currently ${sum.toFixed(2)}%).`,
    );
  }
}
