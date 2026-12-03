import { describe, expect, it } from "vitest";
import { calculateRebalance } from "@/src/domain/rebalance";
import { buildHoldings } from "@/src/domain/holdings";
import { targetsSumTo100 } from "@/src/domain/targets";
import { InMemoryStorage } from "./memory";
import {
  EXAMPLE_COMPONENTS,
  HEADERS,
  SchemaValidationError,
  SHEET_NAMES,
  sheetsMissingTrailingColumns,
  sheetsWithObsoleteColumns,
  validateHeaders,
} from "./schema";
import { rowToComponent, settingsFromKeyValues } from "./mappers";

describe("schema validation", () => {
  it("accepts the expected headers", () => {
    const found = Object.fromEntries(
      SHEET_NAMES.map((name) => [name, [...HEADERS[name]]]),
    );
    expect(() => validateHeaders(found)).not.toThrow();
  });

  it("errors clearly when a header is renamed", () => {
    const found = Object.fromEntries(
      SHEET_NAMES.map((name) => [name, [...HEADERS[name]]]),
    ) as Record<string, string[]>;
    found.Components = [...HEADERS.Components];
    found.Components[0] = "asset_name";

    expect(() => validateHeaders(found)).toThrow(SchemaValidationError);
    try {
      validateHeaders(found);
    } catch (e) {
      const err = e as SchemaValidationError;
      expect(err.details.some((d) => d.includes('expected "name"'))).toBe(true);
    }
  });

  it("treats a missing trailing column as an upgrade, not a renamed header", () => {
    const found = Object.fromEntries(
      SHEET_NAMES.map((name) => [name, [...HEADERS[name]]]),
    ) as Record<string, string[]>;
    found.Components = HEADERS.Components.slice(0, -1);
    expect(sheetsMissingTrailingColumns(found)).toEqual(["Components"]);

    found.Components = ["asset", ...HEADERS.Components.slice(1, -1)];
    expect(sheetsMissingTrailingColumns(found)).toEqual([]);
  });

  it("drops a leftover fees column when the other transaction headers match", () => {
    const found = Object.fromEntries(
      SHEET_NAMES.map((name) => [name, [...HEADERS[name]]]),
    ) as Record<string, string[]>;
    const headers: string[] = [...HEADERS.Transactions];
    headers.splice(headers.indexOf("note"), 0, "fees");
    found.Transactions = headers;
    expect(sheetsWithObsoleteColumns(found)).toEqual(["Transactions"]);

    found.Transactions = ["date", "asset", "units", "price", "currency", "fees", "note"];
    expect(sheetsWithObsoleteColumns(found)).toEqual([]);
  });

  it("errors when a sheet is missing", () => {
    const found = Object.fromEntries(
      SHEET_NAMES.filter((n) => n !== "PriceHistory").map((name) => [
        name,
        [...HEADERS[name]],
      ]),
    );
    expect(() => validateHeaders(found)).toThrow(SchemaValidationError);
    try {
      validateHeaders(found);
    } catch (e) {
      const err = e as SchemaValidationError;
      expect(err.details.some((d) => d.includes("PriceHistory"))).toBe(true);
    }
  });
});

describe("InMemoryStorage", () => {
  it("seeds example components on first ensureReady", async () => {
    const store = new InMemoryStorage();
    await store.ensureReady();
    const components = await store.listComponents();
    expect(components).toHaveLength(EXAMPLE_COMPONENTS.length);
    expect(targetsSumTo100(components)).toBe(true);
    expect(components.map((c) => c.name)).toContain("Bitcoin");
  });

  it("appends transactions and upserts prices", async () => {
    const store = new InMemoryStorage();
    await store.ensureReady();
    await store.appendTransaction({
      date: "2024-01-01",
      component: "Bitcoin",
      units: 0.01,
      price: 40000,
      currency: "USD",
      note: "example",
    });
    await store.upsertPrices([
      {
        component: "Bitcoin",
        lastPrice: 50000,
        currency: "USD",
        priceEur: 46000,
        source: "test",
        updatedAt: "2024-01-02T00:00:00Z",
        status: "ok",
      },
    ]);
    const txs = await store.listTransactions();
    const prices = await store.listPrices();
    expect(txs).toHaveLength(1);
    expect(prices[0].priceEur).toBe(46000);
  });

  it("round-trips settings and rebalance history", async () => {
    const store = new InMemoryStorage();
    await store.ensureReady();
    const settings = settingsFromKeyValues({
      default_deposit: "750",
      notify_channel: "browser",
      bitcoin_rule_enabled: "TRUE",
    });
    await store.saveSettings(settings);
    const loaded = await store.getSettings();
    expect(loaded.defaultDeposit).toBe(750);
    expect(loaded.notifyChannel).toBe("browser");
    expect(loaded.bitcoinRule.enabled).toBe(true);

    await store.appendRebalanceHistory({
      date: "2024-03-01",
      depositEur: 750,
      planJson: [
        {
          component: "Bitcoin",
          ticker: "bitcoin",
          alsoHeldAt: [],
          amountEur: 100,
          units: 0.002,
          priceEur: 50000,
          resultingPercent: 15,
          targetPercent: 15,
          skippedForMinOrder: false,
        },
      ],
      leftoverEur: 0,
      note: "test",
    });
    const history = await store.listRebalanceHistory();
    expect(history).toHaveLength(1);
    expect(history[0].planJson[0].component).toBe("Bitcoin");
  });

  it("works with domain rebalance against seeded example data", async () => {
    const store = new InMemoryStorage();
    await store.ensureReady();
    const components = await store.listComponents();
    const holdings = buildHoldings(components, [], []);
    // Zero prices → zero values; deposit splits by gaps (= targets from empty)
    const priced = holdings.map((h, i) => ({
      ...h,
      priceEur: 10 + i,
      valueEur: 0,
    }));
    const plan = calculateRebalance(priced, { depositEur: 500, minOrderEur: 1 });
    expect(plan.lines.reduce((s, l) => s + l.amountEur, 0) + plan.leftoverEur).toBeCloseTo(
      500,
    );
  });
});

describe("example seed", () => {
  it("maps example rows to components that sum to 100%", () => {
    const components = EXAMPLE_COMPONENTS.map((r) => rowToComponent({ ...r }));
    expect(targetsSumTo100(components)).toBe(true);
    expect(components.find((c) => c.name === "Bitcoin")?.group).toBe("Crypto");
    const equityTargets = components
      .filter((c) => c.group === "Equities")
      .reduce((sum, c) => sum + c.targetPercent, 0);
    expect(equityTargets).toBe(85);
  });
});
