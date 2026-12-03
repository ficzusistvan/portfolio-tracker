import { describe, expect, it } from "vitest";
import { compareNames } from "@/src/domain/sort";
import { InMemoryStorage } from "@/src/storage/memory";
import { loadPortfolioSnapshot, totalsFromHistory } from "./portfolio";

describe("loadPortfolioSnapshot", () => {
  it("loads example components with valid targets", async () => {
    const storage = new InMemoryStorage();
    const snapshot = await loadPortfolioSnapshot(storage);
    expect(snapshot.components.length).toBeGreaterThan(0);
    expect(snapshot.targetsValid).toBe(true);
    expect(snapshot.totalValueEur).toBe(0);
    expect(snapshot.allocation).toHaveLength(snapshot.components.length);
    expect(snapshot.components.map((component) => component.name)).toEqual([
      "Bitcoin",
      "iShares Core MSCI EM IMI",
      "iShares Core MSCI World",
      "iShares Core S&P 500",
      "TVBETETF",
    ]);
    expect(snapshot.allocation.map((row) => row.component)).toEqual(
      snapshot.components.map((component) => component.name),
    );
    expect(snapshot.groups.map((group) => group.group)).toEqual([
      "Crypto",
      "Equities",
    ]);
    expect(snapshot.groups.find((group) => group.group === "Equities")).toMatchObject({
      targetPercent: 85,
      componentCount: 4,
    });
  });

  it("sorts components by name even when storage order differs", async () => {
    const storage = new InMemoryStorage();
    await storage.ensureReady();
    const stored = await storage.listComponents();
    await storage.saveComponents([...stored].reverse());
    const snapshot = await loadPortfolioSnapshot(storage);
    const names = snapshot.components.map((component) => component.name);
    expect(names).toEqual([...names].sort(compareNames));
    expect(snapshot.holdings.map((holding) => holding.component)).toEqual(names);
  });

  it("builds value history totals by date", () => {
    const series = totalsFromHistory([
      { date: "2024-01-02", component: "A", valueEur: 40, totalEur: 100 },
      { date: "2024-01-02", component: "B", valueEur: 60, totalEur: 100 },
      { date: "2024-01-01", component: "A", valueEur: 30, totalEur: 80 },
    ]);
    expect(series).toEqual([
      { date: "2024-01-01", totalEur: 80 },
      { date: "2024-01-02", totalEur: 100 },
    ]);
  });

  it("loads without crashing on a shared-ticker target conflict and surfaces orphaned transactions", async () => {
    const storage = new InMemoryStorage();
    await storage.ensureReady();
    await storage.saveComponents([
      {
        name: "VWCE (A)",
        type: "etf",
        ticker: "VWCE.DE",
        currency: "EUR",
        broker: "A",
        group: "Equities",
        targetPercent: 60,
        fractional: false,
      },
      {
        name: "VWCE (B)",
        type: "etf",
        ticker: "VWCE.DE",
        currency: "EUR",
        broker: "B",
        group: "Equities",
        targetPercent: 40,
        fractional: false,
      },
    ]);
    await storage.appendTransaction({
      date: "2024-01-01",
      component: "Renamed ETF",
      units: 5,
      price: 100,
      currency: "EUR",
      note: "",
    });

    const snapshot = await loadPortfolioSnapshot(storage);
    expect(snapshot.targetsValid).toBe(false);
    expect(snapshot.targetError).toMatch(/different targets/);
    expect(snapshot.components).toHaveLength(2);
    expect(snapshot.orphanedTransactions).toEqual(["Renamed ETF"]);
  });
});
