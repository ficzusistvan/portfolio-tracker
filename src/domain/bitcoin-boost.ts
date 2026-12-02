import type { BitcoinBoostInfo, BitcoinBoostInput, BitcoinRuleSettings } from "./types";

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
  if (!settings.enabled || average200d <= 0 || price <= 0) {
    return 1;
  }

  const discount = (average200d - price) / average200d;
  if (discount <= 0) {
    return 1;
  }

  let multiplier = 1;
  if (discount >= settings.threshold2) {
    multiplier = settings.multiplier2;
  } else if (discount >= settings.threshold1) {
    multiplier = settings.multiplier1;
  }

  return Math.min(multiplier, settings.cap);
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
  const multiplier = bitcoinBoostMultiplier(
    input.price,
    input.average200d,
    input.settings,
  );
  const discountFraction =
    input.average200d > 0
      ? Math.max(0, (input.average200d - input.price) / input.average200d)
      : 0;

  if (multiplier <= 1 || before <= 0 || depositEur <= 0) {
    return {
      amounts: { ...amounts },
      info: {
        applied: false,
        price: input.price,
        average200d: input.average200d,
        discountFraction,
        multiplier: 1,
        bitcoinAmountBefore: before,
        bitcoinAmountAfter: before,
      },
    };
  }

  let after = Math.min(before * multiplier, depositEur);
  const others = Object.keys(amounts).filter((k) => k !== name);
  const othersTotalBefore = others.reduce((s, k) => s + (amounts[k] ?? 0), 0);
  const remainingForOthers = depositEur - after;

  const next: AmountMap = { ...amounts, [name]: after };

  if (others.length === 0) {
    next[name] = depositEur;
    after = depositEur;
  } else if (othersTotalBefore <= 0) {
    const each = remainingForOthers / others.length;
    for (const k of others) {
      next[k] = each;
    }
  } else {
    const scale = remainingForOthers / othersTotalBefore;
    for (const k of others) {
      next[k] = (amounts[k] ?? 0) * scale;
    }
  }

  return {
    amounts: next,
    info: {
      applied: true,
      price: input.price,
      average200d: input.average200d,
      discountFraction,
      multiplier,
      bitcoinAmountBefore: before,
      bitcoinAmountAfter: after,
    },
  };
}
