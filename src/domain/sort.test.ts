import { describe, expect, it } from "vitest";
import { compareDateThenName, compareNameThenDate, compareNames, sortByName } from "./sort";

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

describe("compareNameThenDate", () => {
  it("orders by component name, then date", () => {
    const rows = [
      { name: "Bitcoin", date: "2024-03-01" },
      { name: "Alpha", date: "2024-06-01" },
      { name: "Bitcoin", date: "2024-01-01" },
    ].sort(compareNameThenDate);
    expect(rows).toEqual([
      { name: "Alpha", date: "2024-06-01" },
      { name: "Bitcoin", date: "2024-01-01" },
      { name: "Bitcoin", date: "2024-03-01" },
    ]);
  });
});

describe("compareDateThenName", () => {
  it("orders by date, then component name", () => {
    const rows = [
      { date: "2024-02-01", name: "Bitcoin" },
      { date: "2024-01-01", name: "World" },
      { date: "2024-01-01", name: "Alpha" },
    ].sort(compareDateThenName);
    expect(rows).toEqual([
      { date: "2024-01-01", name: "Alpha" },
      { date: "2024-01-01", name: "World" },
      { date: "2024-02-01", name: "Bitcoin" },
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
