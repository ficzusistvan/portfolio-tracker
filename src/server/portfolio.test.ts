import { describe, expect, it } from "vitest";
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
});
