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

const DEFAULT_SCOPE = "default";

const pendingNotificationsByScope = new Map<
  string,
  PendingBrowserNotification[]
>();

export function listPendingNotifications(
  scopeKey = DEFAULT_SCOPE,
): PendingBrowserNotification[] {
  return [...(pendingNotificationsByScope.get(scopeKey) ?? [])];
}

export function clearPendingNotifications(scopeKey = DEFAULT_SCOPE): void {
  pendingNotificationsByScope.delete(scopeKey);
}

export function enqueueBrowserNotification(
  title: string,
  body: string,
  scopeKey = DEFAULT_SCOPE,
): void {
  const list = pendingNotificationsByScope.get(scopeKey) ?? [];
  list.push({
    id: `n-${Date.now()}`,
    title,
    body,
    createdAt: new Date().toISOString(),
  });
  pendingNotificationsByScope.set(scopeKey, list);
}

/**
 * Refresh prices, run default-deposit rebalance, save history, queue browser notification.
 */
export async function runScheduledRebalance(
  storage: Storage,
  refreshService?: PriceRefreshService,
  scopeKey = DEFAULT_SCOPE,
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
    note: SCHEDULED_REBALANCE_NOTE,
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
      scopeKey,
    );
  }

  return { depositEur: plan.depositEur, lineCount: plan.lines.length };
}

export const SCHEDULED_REBALANCE_NOTE = "Scheduled monthly calculation";

const scheduleChecksByScope = new Map<string, Promise<boolean>>();

/**
 * On the configured day, once local time has reached the configured time,
 * run the monthly plan a single time. Later visits the same day do nothing.
 * Returns false when another check is already in progress.
 */
export function runScheduleIfDue(
  storage: Storage,
  now = new Date(),
  refreshService?: PriceRefreshService,
  scopeKey = DEFAULT_SCOPE,
): Promise<boolean> {
  const existing = scheduleChecksByScope.get(scopeKey);
  if (existing) {
    return existing.then(
      () => false,
      () => false,
    );
  }
  const check = runScheduleIfDueNow(storage, now, refreshService, scopeKey).finally(
    () => {
      scheduleChecksByScope.delete(scopeKey);
    },
  );
  scheduleChecksByScope.set(scopeKey, check);
  return check;
}

async function runScheduleIfDueNow(
  storage: Storage,
  now: Date,
  refreshService?: PriceRefreshService,
  scopeKey = DEFAULT_SCOPE,
): Promise<boolean> {
  const settings = await storage.getSettings();
  if (!isSchedulePending(now, settings.scheduleDay, settings.scheduleTime)) {
    return false;
  }
  const history = await storage.listRebalanceHistory();
  if (scheduledRunAlreadyRecorded(history, now)) return false;
  await runScheduledRebalance(storage, refreshService, scopeKey);
  return true;
}

/** True once local time is at or past the configured day and time. */
export function isSchedulePending(
  now: Date,
  scheduleDay: number,
  scheduleTime: string,
): boolean {
  const [hh, mm] = scheduleTime.split(":").map((p) => Number(p));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return false;
  if (now.getDate() !== scheduleDay) return false;
  const due = new Date(now);
  due.setHours(hh, mm, 0, 0);
  return now.getTime() >= due.getTime();
}

export function scheduledRunAlreadyRecorded(
  history: ReadonlyArray<{ date: string; note: string }>,
  now: Date,
): boolean {
  return history.some((row) => {
    if (row.note !== SCHEDULED_REBALANCE_NOTE) return false;
    const when = new Date(row.date);
    return (
      when.getFullYear() === now.getFullYear() &&
      when.getMonth() === now.getMonth() &&
      when.getDate() === now.getDate()
    );
  });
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
