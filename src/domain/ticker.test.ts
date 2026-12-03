import { describe, expect, it } from "vitest";
import { calculateRebalance } from "./rebalance";
import { sumTargetPercents, targetsSumTo100 } from "./targets";
import { aggregateByTicker, tickersInSeveralGroups } from "./ticker";
import type { Holding } from "./types";

function lot(
  partial: Partial<Holding> & Pick<Holding, "component" | "targetPercent" | "ticker">,
): Holding {
  const valueEur = partial.valueEur ?? 0;
  return {
    component: partial.component,
    units: partial.units ?? 0,
    priceEur: partial.priceEur ?? 100,
    valueEur,
    targetPercent: partial.targetPercent,
    fractional: partial.fractional ?? false,
    type: partial.type ?? "etf",
    group: partial.group ?? "",
    ticker: partial.ticker,
    broker: partial.broker ?? "",
    alsoHeldAt: [],
    lots: [],
  };
}

describe("shared ticker targets", () => {
  it("counts one target when several components use the same ticker", () => {
    const rows = [
      { ticker: "VWCE.DE", name: "VWCE (XTB)", targetPercent: 25 },
      { ticker: "vwce.de", name: "VWCE (Tradeville)", targetPercent: 25 },
      { ticker: "IWDA.AS", name: "World", targetPercent: 75 },
    ];
    expect(sumTargetPercents(rows)).toBe(100);
    expect(targetsSumTo100(rows)).toBe(true);
  });

  it("rejects different targets on one ticker", () => {
    const rows = [
      { ticker: "VWCE.DE", name: "A", targetPercent: 25 },
      { ticker: "VWCE.DE", name: "B", targetPercent: 10 },
      { ticker: "IWDA.AS", name: "C", targetPercent: 65 },
    ];
    expect(targetsSumTo100(rows)).toBe(false);
    expect(() => calculateRebalance([
      lot({ component: "A", ticker: "VWCE.DE", targetPercent: 25 }),
      lot({ component: "B", ticker: "VWCE.DE", targetPercent: 10 }),
      lot({ component: "C", ticker: "IWDA.AS", targetPercent: 65 }),
    ], { depositEur: 100 })).toThrow(/different targets/);
  });

  it("buys the largest lot against the combined value", () => {
    const plan = calculateRebalance(
      [
        lot({
          component: "VWCE (XTB)",
          ticker: "VWCE.DE",
          broker: "XTB",
          targetPercent: 25,
          valueEur: 100,
          units: 1,
          priceEur: 100,
          fractional: true,
        }),
        lot({
          component: "VWCE (Tradeville)",
          ticker: "VWCE.DE",
          broker: "Tradeville",
          targetPercent: 25,
          valueEur: 0,
          units: 0,
          priceEur: 100,
        }),
        lot({
          component: "World",
          ticker: "IWDA.AS",
          targetPercent: 75,
          valueEur: 900,
          units: 9,
          priceEur: 100,
          fractional: true,
        }),
      ],
      { depositEur: 1000 },
    );

    const vwce = plan.lines.find((line) => line.component === "VWCE (XTB)");
    const world = plan.lines.find((line) => line.component === "World");
    expect(plan.lines.map((line) => line.component).sort()).toEqual([
      "VWCE (XTB)",
      "World",
    ]);
    expect(vwce?.amountEur).toBeCloseTo(400);
    expect(vwce?.units).toBeCloseTo(4);
    expect(vwce?.alsoHeldAt).toEqual(["VWCE (Tradeville)"]);
    expect(world?.amountEur).toBeCloseTo(600);
  });

  it("drops the group when the same ticker is split across groups", () => {
    const [position] = aggregateByTicker([
      lot({
        component: "VWCE (XTB)",
        ticker: "VWCE.DE",
        targetPercent: 100,
        group: "Equities",
        valueEur: 40,
      }),
      lot({
        component: "VWCE (Tradeville)",
        ticker: "VWCE.DE",
        targetPercent: 100,
        group: "Satellite",
        valueEur: 10,
      }),
    ]);
    expect(position.group).toBe("");
    expect(position.component).toBe("VWCE (XTB)");
    expect(tickersInSeveralGroups([
      { ticker: "VWCE.DE", name: "VWCE (XTB)", targetPercent: 100, group: "Equities" },
      { ticker: "VWCE.DE", name: "VWCE (Tradeville)", targetPercent: 100, group: "Satellite" },
    ])).toEqual(["VWCE.DE"]);
  });

  it("values an unpriced sibling lot using the shared ticker price", () => {
    const [position] = aggregateByTicker([
      lot({
        component: "VWCE (XTB)",
        ticker: "VWCE.DE",
        targetPercent: 100,
        units: 100,
        priceEur: 0,
        valueEur: 0,
      }),
      lot({
        component: "VWCE (Tradeville)",
        ticker: "VWCE.DE",
        targetPercent: 100,
        units: 5,
        priceEur: 120,
        valueEur: 600,
      }),
    ]);
    expect(position.units).toBe(105);
    expect(position.priceEur).toBe(120);
    expect(position.valueEur).toBeCloseTo(12600);
    expect(position.component).toBe("VWCE (XTB)");
  });

  it("routes buys to preferredVenues with that lot's fractional setting", () => {
    const plan = calculateRebalance(
      [
        lot({
          component: "VWCE (Legacy)",
          ticker: "VWCE.DE",
          targetPercent: 100,
          units: 50,
          priceEur: 100,
          valueEur: 5000,
          fractional: false,
        }),
        lot({
          component: "VWCE (Active)",
          ticker: "VWCE.DE",
          targetPercent: 100,
          units: 1,
          priceEur: 100,
          valueEur: 100,
          fractional: true,
        }),
      ],
      {
        depositEur: 50,
        preferredVenues: { "VWCE.DE": "VWCE (Active)" },
      },
    );
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0].component).toBe("VWCE (Active)");
    expect(plan.lines[0].alsoHeldAt).toEqual(["VWCE (Legacy)"]);
    expect(plan.lines[0].units).toBeCloseTo(0.5);
    expect(plan.lines[0].amountEur).toBeCloseTo(50);
    expect(plan.leftoverEur).toBeCloseTo(0);
  });
});
