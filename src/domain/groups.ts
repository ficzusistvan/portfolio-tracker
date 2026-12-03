import { compareNames } from "./sort";
import type { AllocationRow } from "./types";

export interface GroupAllocation {
  group: string;
  valueEur: number;
  currentPercent: number;
  targetPercent: number;
  diffPp: number;
  componentCount: number;
  underTarget: boolean;
  overTarget: boolean;
}

/** Trimmed group label. Empty means the component is ungrouped. */
export function normalizeGroupName(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ");
}

/** Case-insensitive key. Empty string is the ungrouped bucket. */
export function groupSectionKey(value: string | null | undefined): string {
  return normalizeGroupName(value).toLocaleLowerCase();
}

/**
 * Roll component allocation up by group.
 * Returns nothing when every component is ungrouped, so the dashboard can hide the section.
 * A mix of grouped and ungrouped components keeps an "Ungrouped" row so weights still sum to 100%.
 */
export function buildGroupAllocation(
  rows: readonly Pick<
    AllocationRow,
    "group" | "valueEur" | "currentPercent" | "targetPercent"
  >[],
): GroupAllocation[] {
  if (!rows.some((row) => groupSectionKey(row.group) !== "")) return [];

  const buckets = new Map<
    string,
    {
      group: string;
      valueEur: number;
      currentPercent: number;
      targetPercent: number;
      componentCount: number;
    }
  >();

  for (const row of rows) {
    const key = groupSectionKey(row.group);
    const label = key ? normalizeGroupName(row.group) : "Ungrouped";
    const existing = buckets.get(key);
    if (existing) {
      existing.valueEur += row.valueEur;
      existing.currentPercent += row.currentPercent;
      existing.targetPercent += row.targetPercent;
      existing.componentCount += 1;
    } else {
      buckets.set(key, {
        group: label,
        valueEur: row.valueEur,
        currentPercent: row.currentPercent,
        targetPercent: row.targetPercent,
        componentCount: 1,
      });
    }
  }

  return [...buckets.entries()]
    .map(([key, bucket]) => {
      const diffPp = bucket.currentPercent - bucket.targetPercent;
      return {
        key,
        group: bucket.group,
        valueEur: bucket.valueEur,
        currentPercent: bucket.currentPercent,
        targetPercent: bucket.targetPercent,
        diffPp,
        componentCount: bucket.componentCount,
        underTarget: diffPp < -0.01,
        overTarget: diffPp > 0.01,
      };
    })
    .sort((a, b) => {
      if (a.key === "") return 1;
      if (b.key === "") return -1;
      return compareNames(a.group, b.group);
    })
    .map(({ key: _key, ...group }) => group);
}
