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
});
