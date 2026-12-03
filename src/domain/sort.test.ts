import { describe, expect, it } from "vitest";
import { compareNames, sortByName } from "./sort";

describe("compareNames", () => {
  it("orders case-insensitively and numerically", () => {
    expect(compareNames("bitcoin", "Alpha")).toBeGreaterThan(0);
    expect(compareNames("ETF 2", "ETF 10")).toBeLessThan(0);
    expect(["C40", "bitcoin", "Alpha"].sort(compareNames)).toEqual([
      "Alpha",
      "bitcoin",
      "C40",
    ]);
  });
});

describe("sortByName", () => {
  it("returns a new array sorted by the name field", () => {
    const rows = [{ name: "Zeta" }, { name: "alpha" }, { name: "Mid" }];
    expect(sortByName(rows, (row) => row.name).map((row) => row.name)).toEqual([
      "alpha",
      "Mid",
      "Zeta",
    ]);
    expect(rows.map((row) => row.name)).toEqual(["Zeta", "alpha", "Mid"]);
  });
});
