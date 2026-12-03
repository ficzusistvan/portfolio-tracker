import { describe, expect, it } from "vitest";
import type { PriceRefreshService } from "@/src/prices/refresh";
import { InMemoryStorage } from "@/src/storage/memory";
import {
  clearPendingNotifications,
  isScheduleDue,
  listPendingNotifications,
  runScheduledRebalance,
} from "./monthly";

describe("isScheduleDue", () => {
  it("matches day and time", () => {
    const now = new Date(2024, 0, 1, 9, 0, 0);
    expect(isScheduleDue(now, 1, "09:00")).toBe(true);
    expect(isScheduleDue(now, 1, "09:01")).toBe(false);
    expect(isScheduleDue(now, 2, "09:00")).toBe(false);
  });
});

describe("runScheduledRebalance", () => {
  it("saves history and queues a browser notification", async () => {
    clearPendingNotifications();
    const storage = new InMemoryStorage();
    await storage.ensureReady();
    const components = await storage.listComponents();
    await storage.saveSettings({
      ...(await storage.getSettings()),
      notifyChannel: "browser",
      defaultDeposit: 100,
      minOrderEur: 1,
    });
    await storage.upsertPrices(
      components.map((c) => ({
        component: c.name,
        lastPrice: 10,
        currency: "EUR",
        priceEur: 10,
        source: "test",
        updatedAt: "2024-01-01T00:00:00Z",
        status: "ok" as const,
      })),
    );

    const fakeRefresh = {
      refresh: async () => ({
        quotes: await storage.listPrices(),
        errors: [],
        fxFetchedAt: "2024-01-01T00:00:00Z",
      }),
    } as unknown as PriceRefreshService;

    const result = await runScheduledRebalance(storage, fakeRefresh);
    expect(result.depositEur).toBe(100);
    expect(await storage.listRebalanceHistory()).toHaveLength(1);
    expect(listPendingNotifications()[0]?.title).toMatch(/rebalance/i);
  });

  it("applies and persists the Bitcoin boost 200-day average when enabled", async () => {
    clearPendingNotifications();
    const storage = new InMemoryStorage();
    await storage.ensureReady();
    const components = await storage.listComponents();
    const currentSettings = await storage.getSettings();
    await storage.saveSettings({
      ...currentSettings,
      defaultDeposit: 1000,
      minOrderEur: 1,
      bitcoinRule: {
        ...currentSettings.bitcoinRule,
        enabled: true,
        threshold1: 0.15,
        multiplier1: 1.5,
        threshold2: 0.3,
        multiplier2: 2,
        cap: 2,
      },
    });
    const quotes = components.map((c) => ({
      component: c.name,
      lastPrice: c.ticker === "bitcoin" ? 70 : 10,
      currency: "EUR",
      priceEur: c.ticker === "bitcoin" ? 70 : 10,
      source: "test",
      updatedAt: "2024-01-01T00:00:00Z",
      status: "ok" as const,
    }));

    const fakeRefresh = {
      refresh: async () => ({
        quotes,
        errors: [],
        fxFetchedAt: "2024-01-01T00:00:00Z",
        bitcoinAverage200d: 100,
      }),
    } as unknown as PriceRefreshService;

    await runScheduledRebalance(storage, fakeRefresh);
    const savedSettings = await storage.getSettings();
    expect(savedSettings.bitcoinAverage200d).toBe(100);
    const history = await storage.listRebalanceHistory();
    const btcLine = history[0].planJson.find((l) => l.component === "Bitcoin");
    // Base target is 15% of €1000 = €150; at 30% discount, 2x boost => €300
    expect(btcLine?.amountEur).toBeCloseTo(300);
  });
});
