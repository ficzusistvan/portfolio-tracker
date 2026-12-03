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

/**
 * Validates that every component has a non-empty, unique name (case-insensitive).
 * Transactions and prices are keyed by component name, so blank or duplicate names corrupt balances.
 */
export function validateComponentNames(
  components: readonly { name?: string; component?: string }[],
): string | null {
  const seen = new Map<string, string>();
  const duplicates = new Set<string>();
  let hasEmpty = false;

  for (const row of components) {
    const raw = (row.name ?? row.component ?? "").trim();
    if (!raw) {
      hasEmpty = true;
      continue;
    }
    const key = raw.toLocaleLowerCase();
    if (seen.has(key)) {
      duplicates.add(seen.get(key)!);
    } else {
      seen.set(key, raw);
    }
  }

  const messages: string[] = [];
  if (hasEmpty) {
    messages.push("Every component must have a name.");
  }
  if (duplicates.size > 0) {
    messages.push(
      `Duplicate component name(s): ${[...duplicates].join(", ")}. Each component must have a unique name.`,
    );
  }
  return messages.length > 0 ? messages.join(" ") : null;
}

export function assertValidComponentNames(
  components: readonly { name?: string; component?: string }[],
): void {
  const error = validateComponentNames(components);
  if (error) {
    throw new Error(error);
  }
}
