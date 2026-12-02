import { calculateRebalance } from "@/src/domain/rebalance";
import { createPriceRefreshService } from "@/src/prices/factory";
import {
  mergeWithPreviousPrices,
  type PriceRefreshService,
} from "@/src/prices/refresh";
import { loadPortfolioSnapshot } from "@/src/server/portfolio";
import type { Storage } from "@/src/storage/types";

export interface PendingBrowserNotification {
  id: string;
  title: string;
  body: string;
  createdAt: string;
}

const pendingNotifications: PendingBrowserNotification[] = [];

export function listPendingNotifications(): PendingBrowserNotification[] {
  return [...pendingNotifications];
}

export function clearPendingNotifications(): void {
  pendingNotifications.length = 0;
}

export function enqueueBrowserNotification(
  title: string,
  body: string,
): void {
  pendingNotifications.push({
    id: `n-${Date.now()}`,
    title,
    body,
    createdAt: new Date().toISOString(),
  });
}

/**
 * Refresh prices, run default-deposit rebalance, save history, queue browser notification.
 */
export async function runScheduledRebalance(
  storage: Storage,
  refreshService?: PriceRefreshService,
): Promise<{
  depositEur: number;
  lineCount: number;
}> {
  await storage.ensureReady();
  const settings = await storage.getSettings();

  const components = await storage.listComponents();
  const previous = await storage.listPrices();
  const refresh =
    refreshService ??
    createPriceRefreshService({
      baseCurrency: settings.baseCurrency,
    });
  const result = await refresh.refresh(components);
  const quotes = mergeWithPreviousPrices(result.quotes, previous);
  await storage.upsertPrices(quotes);

  const snapshot = await loadPortfolioSnapshot(storage);
  const plan = calculateRebalance(snapshot.holdings, {
    depositEur: settings.defaultDeposit,
    minOrderEur: settings.minOrderEur,
  });

  await storage.appendRebalanceHistory({
    date: new Date().toISOString(),
    depositEur: plan.depositEur,
    planJson: plan.lines,
    leftoverEur: plan.leftoverEur,
    note: "Scheduled monthly calculation",
  });

  if (settings.notifyChannel === "browser") {
    const buys = plan.lines
      .filter((l) => l.amountEur > 0)
      .map((l) => `${l.component}: €${l.amountEur.toFixed(2)}`)
      .join("; ");
    enqueueBrowserNotification(
      "Monthly rebalance plan ready",
      buys || `Deposit €${plan.depositEur.toFixed(2)} — no buys needed.`,
    );
  }

  return { depositEur: plan.depositEur, lineCount: plan.lines.length };
}

/** True when local time matches configured day + hour:minute (minute window). */
export function isScheduleDue(
  now: Date,
  scheduleDay: number,
  scheduleTime: string,
): boolean {
  const [hh, mm] = scheduleTime.split(":").map((p) => Number(p));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return false;
  return (
    now.getDate() === scheduleDay &&
    now.getHours() === hh &&
    now.getMinutes() === mm
  );
}
