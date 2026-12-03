import { describe, expect, it } from "vitest";
import { buildGroupAllocation, compareComponentsByGroup, normalizeGroupName } from "./groups";

describe("normalizeGroupName", () => {
  it("trims and collapses whitespace", () => {
    expect(normalizeGroupName("  US   equity ")).toBe("US equity");
    expect(normalizeGroupName(undefined)).toBe("");
  });
});

describe("compareComponentsByGroup", () => {
  it("puts groups A–Z, ungrouped last, then name", () => {
    const rows = [
      { name: "Zebra", group: "" },
      { name: "TVBETETF", group: "Equities" },
      { name: "Bitcoin", group: "Crypto" },
      { name: "Alpha", group: "equities" },
    ].sort(compareComponentsByGroup);
    expect(rows.map((row) => row.name)).toEqual([
      "Bitcoin",
      "Alpha",
      "TVBETETF",
      "Zebra",
    ]);
  });
});

describe("buildGroupAllocation", () => {
  it("returns nothing when every component is ungrouped", () => {
    expect(
      buildGroupAllocation([
        { group: "", valueEur: 10, currentPercent: 40, targetPercent: 50 },
        { group: "  ", valueEur: 15, currentPercent: 60, targetPercent: 50 },
      ]),
    ).toEqual([]);
  });

  it("sums weights inside a group and keeps ungrouped money visible", () => {
    const groups = buildGroupAllocation([
      { group: "Equities", valueEur: 250, currentPercent: 25, targetPercent: 25 },
      { group: "equities", valueEur: 250, currentPercent: 25, targetPercent: 60 },
      { group: "", valueEur: 500, currentPercent: 50, targetPercent: 15 },
    ]);

    expect(groups.map((group) => group.group)).toEqual(["Equities", "Ungrouped"]);
    expect(groups[0]).toMatchObject({
      valueEur: 500,
      currentPercent: 50,
      targetPercent: 85,
      componentCount: 2,
      underTarget: true,
      overTarget: false,
    });
    expect(groups[0].diffPp).toBeCloseTo(-35);
    expect(groups[1]).toMatchObject({
      valueEur: 500,
      currentPercent: 50,
      targetPercent: 15,
      componentCount: 1,
      overTarget: true,
    });
  });
});
