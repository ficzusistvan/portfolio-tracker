import type {
  BuyPlanLine,
  Component,
  ComponentType,
  NotifyChannel,
  PriceHistoryRow,
  PriceQuote,
  PriceStatus,
  RebalanceHistoryRecord,
  Settings,
  Transaction,
} from "@/src/domain/types";
import { normalizeGroupName } from "@/src/domain/groups";
import { DEFAULT_SETTINGS, type SettingsKey } from "./schema";

const COMPONENT_TYPES = new Set<ComponentType>([
  "etf",
  "stock",
  "index_fund",
  "crypto",
]);

const PRICE_STATUSES = new Set<PriceStatus>([
  "ok",
  "manual",
  "stale",
  "error",
]);

export function parseBool(value: string | boolean | undefined): boolean {
  if (typeof value === "boolean") return value;
  const v = (value ?? "").toString().trim().toUpperCase();
  return v === "TRUE" || v === "1" || v === "YES";
}

export function formatBool(value: boolean): string {
  return value ? "TRUE" : "FALSE";
}

export function parseNumber(value: string | number | undefined, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const n = Number(String(value ?? "").replace(",", ".").trim());
  return Number.isFinite(n) ? n : fallback;
}

export function rowToComponent(row: Record<string, string>): Component {
  const typeRaw = (row.type ?? "").trim().toLowerCase() as ComponentType;
  const type = COMPONENT_TYPES.has(typeRaw) ? typeRaw : "etf";
  return {
    name: (row.name ?? "").trim(),
    type,
    ticker: (row.ticker ?? "").trim(),
    currency: (row.currency ?? "EUR").trim().toUpperCase(),
    broker: (row.broker ?? "").trim(),
    group: normalizeGroupName(row.group),
    targetPercent: parseNumber(row.target_percent),
    fractional: parseBool(row.fractional),
  };
}

export function componentToRow(c: Component): Record<string, string> {
  return {
    name: c.name,
    type: c.type,
    ticker: c.ticker,
    currency: c.currency,
    broker: c.broker,
    target_percent: String(c.targetPercent),
    fractional: formatBool(c.fractional),
    group: normalizeGroupName(c.group),
  };
}

export function rowToTransaction(row: Record<string, string>): Transaction {
  return {
    date: (row.date ?? "").trim(),
    component: (row.component ?? "").trim(),
    units: parseNumber(row.units),
    price: parseNumber(row.price),
    currency: (row.currency ?? "EUR").trim().toUpperCase(),
    note: (row.note ?? "").trim(),
  };
}

export function transactionToRow(tx: Transaction): Record<string, string> {
  return {
    date: tx.date,
    component: tx.component,
    units: String(tx.units),
    price: tx.price > 0 ? String(tx.price) : "",
    currency: tx.currency,
    note: tx.note,
  };
}

export function rowToPrice(row: Record<string, string>): PriceQuote {
  const statusRaw = (row.status ?? "ok").trim().toLowerCase() as PriceStatus;
  return {
    component: (row.component ?? "").trim(),
    lastPrice: parseNumber(row.last_price),
    currency: (row.currency ?? "EUR").trim().toUpperCase(),
    priceEur: parseNumber(row.price_eur),
    source: (row.source ?? "").trim(),
    updatedAt: (row.updated_at ?? "").trim(),
    status: PRICE_STATUSES.has(statusRaw) ? statusRaw : "error",
  };
}

export function priceToRow(p: PriceQuote): Record<string, string> {
  return {
    component: p.component,
    last_price: String(p.lastPrice),
    currency: p.currency,
    price_eur: String(p.priceEur),
    source: p.source,
    updated_at: p.updatedAt,
    status: p.status,
  };
}

export function rowToPriceHistory(row: Record<string, string>): PriceHistoryRow {
  return {
    date: (row.date ?? "").trim(),
    component: (row.component ?? "").trim(),
    valueEur: parseNumber(row.value_eur),
    totalEur: parseNumber(row.total_eur),
  };
}

export function priceHistoryToRow(r: PriceHistoryRow): Record<string, string> {
  return {
    date: r.date,
    component: r.component,
    value_eur: String(r.valueEur),
    total_eur: String(r.totalEur),
  };
}

export function settingsFromKeyValues(
  entries: Partial<Record<SettingsKey, string>>,
): Settings {
  const get = (key: SettingsKey) => entries[key] ?? DEFAULT_SETTINGS[key];
  const channel = get("notify_channel").toLowerCase();
  const rawBtcAvg = (entries.bitcoin_average_200d ?? "").trim();
  const parsedBtcAvg = rawBtcAvg ? parseNumber(rawBtcAvg, NaN) : NaN;
  return {
    baseCurrency: get("base_currency").toUpperCase(),
    defaultDeposit: parseNumber(get("default_deposit"), 500),
    scheduleDay: Math.min(28, Math.max(1, Math.round(parseNumber(get("schedule_day"), 1)))),
    scheduleTime: get("schedule_time") || "09:00",
    minOrderEur: parseNumber(get("min_order_eur"), 10),
    bitcoinRule: {
      enabled: parseBool(get("bitcoin_rule_enabled")),
      threshold1: parseNumber(get("bitcoin_boost_threshold_1"), 0.15),
      multiplier1: parseNumber(get("bitcoin_boost_mult_1"), 1.5),
      threshold2: parseNumber(get("bitcoin_boost_threshold_2"), 0.3),
      multiplier2: parseNumber(get("bitcoin_boost_mult_2"), 2),
      cap: parseNumber(get("bitcoin_boost_cap"), 2),
    },
    bitcoinAverage200d:
      Number.isFinite(parsedBtcAvg) && parsedBtcAvg > 0 ? parsedBtcAvg : null,
    notifyChannel: (channel === "browser" ? "browser" : "none") as NotifyChannel,
  };
}

export function settingsToKeyValues(settings: Settings): Record<SettingsKey, string> {
  return {
    ...DEFAULT_SETTINGS,
    base_currency: settings.baseCurrency,
    default_deposit: String(settings.defaultDeposit),
    schedule_day: String(settings.scheduleDay),
    schedule_time: settings.scheduleTime,
    min_order_eur: String(settings.minOrderEur),
    bitcoin_rule_enabled: formatBool(settings.bitcoinRule.enabled),
    bitcoin_boost_threshold_1: String(settings.bitcoinRule.threshold1),
    bitcoin_boost_mult_1: String(settings.bitcoinRule.multiplier1),
    bitcoin_boost_threshold_2: String(settings.bitcoinRule.threshold2),
    bitcoin_boost_mult_2: String(settings.bitcoinRule.multiplier2),
    bitcoin_boost_cap: String(settings.bitcoinRule.cap),
    bitcoin_average_200d:
      settings.bitcoinAverage200d != null &&
      Number.isFinite(settings.bitcoinAverage200d) &&
      settings.bitcoinAverage200d > 0
        ? String(settings.bitcoinAverage200d)
        : "",
    notify_channel: settings.notifyChannel,
    notify_email: DEFAULT_SETTINGS.notify_email,
    notify_telegram_chat_id: DEFAULT_SETTINGS.notify_telegram_chat_id,
  };
}

export function rowToRebalanceHistory(
  row: Record<string, string>,
): RebalanceHistoryRecord {
  let planJson: BuyPlanLine[] = [];
  try {
    const parsed = JSON.parse(row.plan_json || "[]");
    if (Array.isArray(parsed)) planJson = parsed;
  } catch {
    planJson = [];
  }
  return {
    date: (row.date ?? "").trim(),
    depositEur: parseNumber(row.deposit_eur),
    planJson,
    leftoverEur: parseNumber(row.leftover_eur),
    note: (row.note ?? "").trim(),
  };
}

export function rebalanceHistoryToRow(
  r: RebalanceHistoryRecord,
): Record<string, string> {
  return {
    date: r.date,
    deposit_eur: String(r.depositEur),
    plan_json: JSON.stringify(r.planJson),
    leftover_eur: String(r.leftoverEur),
    note: r.note,
  };
}
