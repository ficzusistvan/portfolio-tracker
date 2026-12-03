import { describe, expect, it } from "vitest";
import { buildAllocation } from "./allocation";
import {
  applyBitcoinBoost,
  bitcoinBoostMultiplier,
} from "./bitcoin-boost";
import { buildHoldings, totalValueEur, unitsByComponent } from "./holdings";
import {
  allocateDeposit,
  applyMinOrder,
  calculateRebalance,
  formatPlanAsCsv,
  formatPlanAsText,
} from "./rebalance";
import {
  assertTargetsSumTo100,
  sumTargetPercents,
  targetsSumTo100,
} from "./targets";
import type {
  BitcoinRuleSettings,
  Component,
  Holding,
  PriceQuote,
  Transaction,
} from "./types";

function holding(
  partial: Partial<Holding> & Pick<Holding, "component" | "targetPercent">,
): Holding {
  const priceEur = partial.priceEur ?? 100;
  const units = partial.units ?? 0;
  const { valueEur: valueOverride, ...rest } = partial;
  return {
    units,
    priceEur,
    fractional: false,
    type: "etf",
    group: "",
    ticker: "",
    broker: "",
    alsoHeldAt: [],
    lots: [],
    ...rest,
    valueEur: valueOverride ?? units * priceEur,
  };
}

const defaultBtcSettings: BitcoinRuleSettings = {
  enabled: true,
  threshold1: 0.15,
  multiplier1: 1.5,
  threshold2: 0.3,
  multiplier2: 2,
  cap: 2,
};

describe("targets", () => {
  it("detects when targets do not sum to 100%", () => {
    const components = [{ targetPercent: 40 }, { targetPercent: 40 }];
    expect(sumTargetPercents(components)).toBe(80);
    expect(targetsSumTo100(components)).toBe(false);
    expect(() => assertTargetsSumTo100(components)).toThrow(/100%/);
  });

  it("accepts targets that sum to 100%", () => {
    const components = [
      { targetPercent: 25 },
      { targetPercent: 25 },
      { targetPercent: 25 },
      { targetPercent: 10 },
      { targetPercent: 15 },
    ];
    expect(targetsSumTo100(components)).toBe(true);
    expect(() => assertTargetsSumTo100(components)).not.toThrow();
  });

  it("blocks rebalance when targets do not sum to 100%", () => {
    const holdings = [
      holding({ component: "A", targetPercent: 60, valueEur: 600 }),
      holding({ component: "B", targetPercent: 30, valueEur: 400 }),
    ];
    expect(() =>
      calculateRebalance(holdings, { depositEur: 100 }),
    ).toThrow(/100%/);
  });
});

describe("holdings from transactions", () => {
  it("sums units including fractional crypto", () => {
    const txs: Transaction[] = [
      {
        date: "2024-01-01",
        component: "Bitcoin",
        units: 0.1,
        price: 40000,
        currency: "USD",
        note: "",
      },
      {
        date: "2024-02-01",
        component: "Bitcoin",
        units: 0.05,
        price: 42000,
        currency: "USD",
        note: "",
      },
      {
        date: "2024-01-01",
        component: "World",
        units: 10,
        price: 80,
        currency: "EUR",
        note: "",
      },
    ];
    const units = unitsByComponent(txs);
    expect(units.get("Bitcoin")).toBeCloseTo(0.15);
    expect(units.get("World")).toBe(10);
  });

  it("builds holdings with zero units when there are no transactions", () => {
    const components: Component[] = [
      {
        name: "World",
        type: "etf",
        ticker: "IWDA.AS",
        currency: "EUR",
        broker: "",
        group: "",
        targetPercent: 100,
        fractional: false,
      },
    ];
    const prices: PriceQuote[] = [
      {
        component: "World",
        lastPrice: 90,
        currency: "EUR",
        priceEur: 90,
        source: "test",
        updatedAt: "2024-01-01T00:00:00Z",
        status: "ok",
      },
    ];
    const holdings = buildHoldings(components, [], prices);
    expect(holdings).toHaveLength(1);
    expect(holdings[0].units).toBe(0);
    expect(holdings[0].valueEur).toBe(0);
  });
});

describe("allocateDeposit", () => {
  it("handles zero holdings by filling toward targets from empty", () => {
    const holdings = [
      holding({ component: "A", targetPercent: 50, valueEur: 0, priceEur: 10 }),
      holding({ component: "B", targetPercent: 50, valueEur: 0, priceEur: 10 }),
    ];
    const deposit = 200;
    const amounts = allocateDeposit(holdings, deposit, deposit);
    expect(amounts.A).toBeCloseTo(100);
    expect(amounts.B).toBeCloseTo(100);
  });

  it("splits deposit proportional to gaps when deposit is smaller than gaps", () => {
    // A underweight, B overweight. All new money goes to A.
    const holdings = [
      holding({ component: "A", targetPercent: 50, valueEur: 100, priceEur: 10 }),
      holding({ component: "B", targetPercent: 50, valueEur: 900, priceEur: 10 }),
    ];
    const amounts = allocateDeposit(holdings, 100, 1100);
    expect(amounts.A).toBeCloseTo(100);
    expect(amounts.B).toBeCloseTo(0);
  });

  it("when balanced, gap sum equals deposit and split follows target weights", () => {
    const holdings = [
      holding({ component: "A", targetPercent: 50, valueEur: 500, priceEur: 10 }),
      holding({ component: "B", targetPercent: 50, valueEur: 500, priceEur: 10 }),
    ];
    const amounts = allocateDeposit(holdings, 200, 1200);
    expect(amounts.A).toBeCloseTo(100);
    expect(amounts.B).toBeCloseTo(100);
  });

  it("fills gaps then splits remainder by target weight when gap sum is below deposit", () => {
    // With targets summing to 100%, gapSum is always >= deposit. This branch is
    // defensive (e.g. target weights summing under 100%). Gaps are 0; the full
    // deposit is split by relative target weights 40:40.
    const holdings = [
      holding({ component: "A", targetPercent: 40, valueEur: 400, priceEur: 10 }),
      holding({ component: "B", targetPercent: 40, valueEur: 400, priceEur: 10 }),
    ];
    const amounts = allocateDeposit(holdings, 200, 1000);
    expect(amounts.A + amounts.B).toBeCloseTo(200);
    expect(amounts.A).toBeCloseTo(100);
    expect(amounts.B).toBeCloseTo(100);
  });

  it("puts all new money into the underweight when one component is far over target", () => {
    const holdings = [
      holding({
        component: "Over",
        targetPercent: 25,
        valueEur: 700,
        priceEur: 10,
      }),
      holding({
        component: "Under",
        targetPercent: 75,
        valueEur: 300,
        priceEur: 10,
      }),
    ];
    const amounts = allocateDeposit(holdings, 100, 1100);
    expect(amounts.Over).toBeCloseTo(0);
    expect(amounts.Under).toBeCloseTo(100);
  });
});

describe("calculateRebalance rounding and min order", () => {
  it("leaves leftover cash when whole units are required", () => {
    const holdings = [
      holding({
        component: "ETF",
        targetPercent: 100,
        valueEur: 0,
        priceEur: 30,
        fractional: false,
      }),
    ];
    const plan = calculateRebalance(holdings, { depositEur: 100 });
    expect(plan.lines.map((line) => line.component)).toEqual(["ETF"]);
    expect(plan.lines[0].units).toBe(3);
    expect(plan.lines[0].amountEur).toBeCloseTo(90);
    expect(plan.leftoverEur).toBeCloseTo(10);
  });

  it("allows fractional units for crypto", () => {
    const holdings = [
      holding({
        component: "Bitcoin",
        targetPercent: 100,
        valueEur: 0,
        priceEur: 40000,
        fractional: true,
        type: "crypto",
      }),
    ];
    const plan = calculateRebalance(holdings, { depositEur: 100 });
    expect(plan.lines[0].units).toBeCloseTo(100 / 40000);
    expect(plan.lines[0].amountEur).toBeCloseTo(100);
    expect(plan.leftoverEur).toBeCloseTo(0);
  });

  it("skips tiny orders and gives that money to the largest gap", () => {
    const holdings = [
      holding({
        component: "Big",
        targetPercent: 90,
        valueEur: 0,
        priceEur: 1,
        fractional: true,
      }),
      holding({
        component: "Tiny",
        targetPercent: 10,
        valueEur: 0,
        priceEur: 1,
        fractional: true,
      }),
    ];
    const plan = calculateRebalance(holdings, {
      depositEur: 50,
      minOrderEur: 10,
    });
    expect(plan.lines.map((line) => line.component)).toEqual(["Big", "Tiny"]);
    const big = plan.lines.find((l) => l.component === "Big")!;
    const tiny = plan.lines.find((l) => l.component === "Tiny")!;
    expect(tiny.amountEur).toBe(0);
    expect(tiny.skippedForMinOrder).toBe(true);
    expect(big.amountEur).toBeCloseTo(50);
  });

  it("returns buy lines in name order", () => {
    const holdings = [
      holding({
        component: "Zeta",
        targetPercent: 40,
        valueEur: 0,
        priceEur: 1,
        fractional: true,
      }),
      holding({
        component: "Alpha",
        targetPercent: 60,
        valueEur: 0,
        priceEur: 1,
        fractional: true,
      }),
    ];
    const plan = calculateRebalance(holdings, { depositEur: 100 });
    expect(plan.lines.map((line) => line.component)).toEqual(["Alpha", "Zeta"]);
  });
});

describe("bitcoin boost", () => {
  it("returns 1x when price is at or above the 200-day average", () => {
    expect(bitcoinBoostMultiplier(100, 100, defaultBtcSettings)).toBe(1);
    expect(bitcoinBoostMultiplier(110, 100, defaultBtcSettings)).toBe(1);
  });

  it("applies 1.5x at 15% below and 2x at 30% below, capped", () => {
    expect(bitcoinBoostMultiplier(85, 100, defaultBtcSettings)).toBe(1.5);
    expect(bitcoinBoostMultiplier(70, 100, defaultBtcSettings)).toBe(2);
    expect(
      bitcoinBoostMultiplier(50, 100, { ...defaultBtcSettings, cap: 1.8 }),
    ).toBe(1.8);
  });

  it("boosts Bitcoin share and keeps the deposit total unchanged", () => {
    const amounts = { Bitcoin: 100, World: 300, EM: 100 };
    const { amounts: next, info } = applyBitcoinBoost(amounts, 500, {
      bitcoinComponentName: "Bitcoin",
      price: 70,
      average200d: 100,
      settings: defaultBtcSettings,
    });
    expect(info.applied).toBe(true);
    expect(info.multiplier).toBe(2);
    expect(next.Bitcoin).toBeCloseTo(200);
    expect(next.World + next.EM + next.Bitcoin).toBeCloseTo(500);
    expect(next.World / next.EM).toBeCloseTo(300 / 100);
  });

  it("surfaces boost inputs on the rebalance plan", () => {
    const holdings = [
      holding({
        component: "Bitcoin",
        targetPercent: 20,
        valueEur: 100,
        priceEur: 70,
        fractional: true,
        type: "crypto",
      }),
      holding({
        component: "World",
        targetPercent: 80,
        valueEur: 400,
        priceEur: 10,
        fractional: true,
      }),
    ];
    const plan = calculateRebalance(holdings, {
      depositEur: 100,
      bitcoinBoost: {
        bitcoinComponentName: "Bitcoin",
        price: 70,
        average200d: 100,
        settings: defaultBtcSettings,
      },
    });
    expect(plan.bitcoinBoost?.applied).toBe(true);
    expect(plan.bitcoinBoost?.average200d).toBe(100);
    expect(plan.bitcoinBoost?.price).toBe(70);
    expect(plan.bitcoinBoost?.multiplier).toBe(2);
    const spent = plan.lines.reduce((s, l) => s + l.amountEur, 0);
    expect(spent + plan.leftoverEur).toBeCloseTo(100);
  });
});

describe("allocation table helpers", () => {
  it("marks under and over target components", () => {
    const holdings = [
      holding({ component: "A", targetPercent: 50, valueEur: 300 }),
      holding({ component: "B", targetPercent: 50, valueEur: 700 }),
    ];
    const rows = buildAllocation(holdings);
    expect(totalValueEur(holdings)).toBe(1000);
    expect(rows[0].underTarget).toBe(true);
    expect(rows[0].overTarget).toBe(false);
    expect(rows[1].overTarget).toBe(true);
    expect(rows[0].eurToTarget).toBeCloseTo(200);
  });
});

describe("export helpers", () => {
  it("formats text and csv", () => {
    const holdings = [
      holding({
        component: "World",
        targetPercent: 100,
        valueEur: 0,
        priceEur: 50,
        fractional: false,
      }),
    ];
    const plan = calculateRebalance(holdings, { depositEur: 100 });
    const text = formatPlanAsText(plan);
    expect(text).toContain("Deposit: €100.00");
    expect(text).toContain("World:");
    const csv = formatPlanAsCsv(plan);
    expect(csv.split("\n")[0]).toContain("component,amount_eur");
    expect(csv).toContain("World");
  });
});

describe("applyMinOrder", () => {
  it("redistributes tiny amounts to the largest order", () => {
    const { amounts, skipped } = applyMinOrder({ A: 80, B: 15, C: 5 }, 10);
    expect(skipped.has("C")).toBe(true);
    expect(amounts.C).toBe(0);
    expect(amounts.A).toBeCloseTo(85);
    expect(amounts.B).toBeCloseTo(15);
  });
});
