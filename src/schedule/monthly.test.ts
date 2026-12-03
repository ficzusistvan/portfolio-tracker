import { describe, expect, it } from "vitest";
import type { PriceRefreshService } from "@/src/prices/refresh";
import { InMemoryStorage } from "@/src/storage/memory";
import {
  clearPendingNotifications,
  enqueueBrowserNotification,
  isScheduleDue,
  isSchedulePending,
  listPendingNotifications,
  runScheduleIfDue,
  runScheduledRebalance,
  SCHEDULED_REBALANCE_NOTE,
  scheduledRunAlreadyRecorded,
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

describe("monthly schedule window", () => {
  it("is pending on the configured day once the time has passed", () => {
    const now = new Date(2024, 0, 1, 9, 30, 0);
    expect(isSchedulePending(now, 1, "09:00")).toBe(true);
    expect(isSchedulePending(now, 1, "09:30")).toBe(true);
    expect(isSchedulePending(now, 1, "09:31")).toBe(false);
    expect(isSchedulePending(now, 2, "09:00")).toBe(false);
  });

  it("treats an existing scheduled history row for today as already run", () => {
    const now = new Date(2024, 5, 3, 12, 0, 0);
    expect(
      scheduledRunAlreadyRecorded(
        [{ date: now.toISOString(), note: SCHEDULED_REBALANCE_NOTE }],
        now,
      ),
    ).toBe(true);
    expect(
      scheduledRunAlreadyRecorded(
        [{ date: now.toISOString(), note: "Saved from the rebalance page" }],
        now,
      ),
    ).toBe(false);
  });

  it("runs the scheduled plan once while the app is open", async () => {
    clearPendingNotifications();
    const storage = new InMemoryStorage();
    await storage.ensureReady();
    const now = new Date();
    const settings = await storage.getSettings();
    await storage.saveSettings({
      ...settings,
      scheduleDay: now.getDate(),
      scheduleTime: "00:00",
      notifyChannel: "browser",
      defaultDeposit: 100,
      minOrderEur: 1,
    });
    const components = await storage.listComponents();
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
        fxFetchedAt: now.toISOString(),
      }),
    } as unknown as PriceRefreshService;

    await expect(runScheduleIfDue(storage, now, fakeRefresh)).resolves.toBe(true);
    await expect(runScheduleIfDue(storage, now, fakeRefresh)).resolves.toBe(false);
    expect(await storage.listRebalanceHistory()).toHaveLength(1);
    expect(listPendingNotifications()[0]?.title).toMatch(/rebalance/i);
  });

  it("isolates pending notifications per session scope", () => {
    clearPendingNotifications("session-a");
    clearPendingNotifications("session-b");
    enqueueBrowserNotification("Title A", "Body A", "session-a");
    expect(listPendingNotifications("session-a")).toHaveLength(1);
    expect(listPendingNotifications("session-b")).toHaveLength(0);
    clearPendingNotifications("session-b");
    expect(listPendingNotifications("session-a")).toHaveLength(1);
    clearPendingNotifications("session-a");
    expect(listPendingNotifications("session-a")).toHaveLength(0);
  });
});
