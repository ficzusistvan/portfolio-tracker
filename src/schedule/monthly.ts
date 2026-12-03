import { findBitcoinPosition } from "@/src/domain/bitcoin-boost";
import { calculateRebalance } from "@/src/domain/rebalance";
import { aggregateByTicker } from "@/src/domain/ticker";
import type { BitcoinBoostInput } from "@/src/domain/types";
import { formatMoney } from "@/src/lib/format";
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
  let settings = await storage.getSettings();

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

  if (
    result.bitcoinAverage200d != null &&
    Number.isFinite(result.bitcoinAverage200d) &&
    result.bitcoinAverage200d > 0 &&
    settings.bitcoinAverage200d !== result.bitcoinAverage200d
  ) {
    settings = {
      ...settings,
      bitcoinAverage200d: result.bitcoinAverage200d,
    };
    await storage.saveSettings(settings);
  }

  const snapshot = await loadPortfolioSnapshot(storage);
  const btcAverage =
    result.bitcoinAverage200d ?? settings.bitcoinAverage200d ?? null;

  let bitcoinBoost: BitcoinBoostInput | undefined;
  if (settings.bitcoinRule.enabled && btcAverage != null && btcAverage > 0) {
    const positions = aggregateByTicker(snapshot.holdings);
    const btc = findBitcoinPosition(positions);
    if (btc && btc.priceEur > 0) {
      bitcoinBoost = {
        bitcoinComponentName: btc.component,
        price: btc.priceEur,
        average200d: btcAverage,
        settings: settings.bitcoinRule,
      };
    }
  }

  const plan = calculateRebalance(snapshot.holdings, {
    depositEur: settings.defaultDeposit,
    minOrderEur: settings.minOrderEur,
    bitcoinBoost,
    baseCurrency: settings.baseCurrency,
  });

  await storage.appendRebalanceHistory({
    date: new Date().toISOString(),
    depositEur: plan.depositEur,
    planJson: plan.lines,
    leftoverEur: plan.leftoverEur,
    note: "Scheduled monthly calculation",
  });

  if (settings.notifyChannel === "browser") {
    const money = (value: number) => formatMoney(value, settings.baseCurrency);
    const buys = plan.lines
      .filter((l) => l.amountEur > 0)
      .map((l) => `${l.component}: ${money(l.amountEur)}`)
      .join("; ");
    enqueueBrowserNotification(
      "Monthly rebalance plan ready",
      buys || `Deposit ${money(plan.depositEur)} — no buys needed.`,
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
