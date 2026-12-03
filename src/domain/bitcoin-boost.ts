import type {
  BitcoinBoostInfo,
  BitcoinBoostInput,
  BitcoinRuleSettings,
  Holding,
  Settings,
} from "./types";

const BITCOIN_TICKERS = new Set(["bitcoin", "btc", "xbt"]);
const BITCOIN_NAMES = new Set(["bitcoin", "btc"]);

/**
 * Finds the Bitcoin position for the boost rule.
 * Matches only explicit Bitcoin tickers/names and never falls back to arbitrary crypto assets.
 */
export function findBitcoinPosition(
  positions: readonly Holding[],
): Holding | undefined {
  const byTicker = positions.find((h) => {
    const ticker = h.ticker.trim().toLowerCase();
    return (
      BITCOIN_TICKERS.has(ticker) ||
      ticker.startsWith("btc-") ||
      ticker.startsWith("btc.") ||
      ticker.startsWith("xbt-") ||
      ticker.startsWith("xbt.")
    );
  });
  if (byTicker) return byTicker;

  return positions.find((h) =>
    BITCOIN_NAMES.has(h.component.trim().toLowerCase()),
  );
}

/** Validates Bitcoin boost rule thresholds, multipliers, and cap. */
export function validateBitcoinRuleSettings(
  settings: BitcoinRuleSettings,
): string | null {
  if (!Number.isFinite(settings.threshold1) || settings.threshold1 <= 0 || settings.threshold1 >= 1) {
    return "Bitcoin boost threshold 1 must be a decimal between 0 and 1 (e.g. 0.15 for 15%).";
  }
  if (!Number.isFinite(settings.threshold2) || settings.threshold2 <= 0 || settings.threshold2 >= 1) {
    return "Bitcoin boost threshold 2 must be a decimal between 0 and 1 (e.g. 0.30 for 30%).";
  }
  if (settings.threshold2 < settings.threshold1) {
    return "Bitcoin boost threshold 2 must be greater than or equal to threshold 1.";
  }
  if (!Number.isFinite(settings.multiplier1) || settings.multiplier1 < 1) {
    return "Bitcoin boost multiplier 1 must be at least 1.";
  }
  if (!Number.isFinite(settings.multiplier2) || settings.multiplier2 < 1) {
    return "Bitcoin boost multiplier 2 must be at least 1.";
  }
  if (!Number.isFinite(settings.cap) || settings.cap < 1) {
    return "Bitcoin boost cap must be at least 1.";
  }
  return null;
}

/** Validates all numeric and schedule settings before persisting. */
export function validateSettings(settings: Settings): string | null {
  if (!Number.isFinite(settings.defaultDeposit) || settings.defaultDeposit < 0) {
    return "Default monthly deposit must be a non-negative number.";
  }
  if (!Number.isFinite(settings.minOrderEur) || settings.minOrderEur < 0) {
    return "Minimum order size must be a non-negative number.";
  }
  if (
    !Number.isInteger(settings.scheduleDay) ||
    settings.scheduleDay < 1 ||
    settings.scheduleDay > 28
  ) {
    return "Schedule day of month must be an integer between 1 and 28.";
  }
  const timeMatch = /^(\d{2}):(\d{2})$/.exec((settings.scheduleTime ?? "").trim());
  if (!timeMatch) {
    return "Schedule time must use HH:MM format (e.g. 09:00).";
  }
  const hours = Number(timeMatch[1]);
  const minutes = Number(timeMatch[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return "Schedule time must be a valid 24-hour time (00:00–23:59).";
  }
  if (
    settings.bitcoinAverage200d != null &&
    (!Number.isFinite(settings.bitcoinAverage200d) || settings.bitcoinAverage200d < 0)
  ) {
    return "Bitcoin 200-day average must be a non-negative number.";
  }
  return validateBitcoinRuleSettings(settings.bitcoinRule);
}

/**
 * Returns the boost multiplier based on how far price is below the 200-day average.
 * 1 = no boost. Never returns below 1 when the rule is enabled and price is below average.
 */
export function bitcoinBoostMultiplier(
  price: number,
  average200d: number,
  settings: Pick<
    BitcoinRuleSettings,
    "enabled" | "threshold1" | "multiplier1" | "threshold2" | "multiplier2" | "cap"
  >,
): number {
  if (
    !settings.enabled ||
    !Number.isFinite(average200d) ||
    !Number.isFinite(price) ||
    average200d <= 0 ||
    price <= 0
  ) {
    return 1;
  }

  const discount = (average200d - price) / average200d;
  if (discount <= 0) {
    return 1;
  }

  const tiers = [
    { threshold: settings.threshold1, multiplier: settings.multiplier1 },
    { threshold: settings.threshold2, multiplier: settings.multiplier2 },
  ]
    .filter(
      (tier) =>
        Number.isFinite(tier.threshold) &&
        tier.threshold > 0 &&
        tier.threshold < 1 &&
        Number.isFinite(tier.multiplier) &&
        tier.multiplier >= 1,
    )
    .sort((a, b) => a.threshold - b.threshold);

  let multiplier = 1;
  for (const tier of tiers) {
    if (discount >= tier.threshold) {
      multiplier = tier.multiplier;
    }
  }

  const cap = Number.isFinite(settings.cap) ? Math.max(1, settings.cap) : multiplier;
  return Math.max(1, Math.min(multiplier, cap));
}

export interface AmountMap {
  [component: string]: number;
}

/**
 * Multiplies Bitcoin's deposit share by the boost factor and scales other
 * components down so the total deposit stays the same.
 */
export function applyBitcoinBoost(
  amounts: AmountMap,
  depositEur: number,
  input: BitcoinBoostInput,
): { amounts: AmountMap; info: BitcoinBoostInfo } {
  const name = input.bitcoinComponentName;
  const before = amounts[name] ?? 0;
  const safePrice = Number.isFinite(input.price) ? input.price : 0;
  const safeAvg = Number.isFinite(input.average200d) ? input.average200d : 0;
  const multiplier = bitcoinBoostMultiplier(safePrice, safeAvg, input.settings);
  const discountFraction =
    safeAvg > 0 && safePrice > 0
      ? Math.max(0, (safeAvg - safePrice) / safeAvg)
      : 0;

  if (
    multiplier <= 1 ||
    before <= 0 ||
    !Number.isFinite(depositEur) ||
    depositEur <= 0
  ) {
    return {
      amounts: { ...amounts },
      info: {
        applied: false,
        price: safePrice,
        average200d: safeAvg,
        discountFraction,
        multiplier: 1,
        bitcoinAmountBefore: before,
        bitcoinAmountAfter: before,
      },
    };
  }

  let after = Math.min(before * multiplier, depositEur);
  const others = Object.keys(amounts).filter((k) => k !== name);
  const othersTotalBefore = others.reduce((s, k) => s + Math.max(0, amounts[k] ?? 0), 0);
  const remainingForOthers = Math.max(0, depositEur - after);

  const next: AmountMap = { ...amounts, [name]: after };

  if (others.length === 0) {
    next[name] = depositEur;
    after = depositEur;
  } else if (othersTotalBefore <= 0) {
    // Do not distribute extra money to components that had €0 (overweight or 0% target).
    for (const k of others) {
      next[k] = 0;
    }
  } else {
    const scale = remainingForOthers / othersTotalBefore;
    for (const k of others) {
      next[k] = Math.max(0, amounts[k] ?? 0) * scale;
    }
  }

  return {
    amounts: next,
    info: {
      applied: true,
      price: safePrice,
      average200d: safeAvg,
      discountFraction,
      multiplier,
      bitcoinAmountBefore: before,
      bitcoinAmountAfter: after,
    },
  };
}
