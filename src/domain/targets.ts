import { inspectTargets, type TargetRow } from "./ticker";

const TARGET_SUM_TOLERANCE = 0.01;

export function sumTargetPercents(components: readonly TargetRow[]): number {
  return inspectTargets(components).sum;
}

export function targetsSumTo100(
  components: readonly TargetRow[],
  tolerance = TARGET_SUM_TOLERANCE,
): boolean {
  const inspected = inspectTargets(components);
  return (
    inspected.conflict === null &&
    Math.abs(inspected.sum - 100) <= tolerance
  );
}

export function assertTargetsSumTo100(components: readonly TargetRow[]): void {
  const inspected = inspectTargets(components);
  if (inspected.conflict) {
    throw new Error(inspected.conflict);
  }
  if (Math.abs(inspected.sum - 100) > TARGET_SUM_TOLERANCE) {
    throw new Error(
      `Target percents must sum to 100% (currently ${inspected.sum.toFixed(2)}%).`,
    );
  }
}

export function targetConflict(components: readonly TargetRow[]): string | null {
  return inspectTargets(components).conflict;
}
