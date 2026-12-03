import {
  SUPPORTED_CURRENCIES,
  isCurrency,
  type Currency,
} from "@/src/domain/currencies";
import type { PriceQuote } from "@/src/domain/types";
import type { FxRates } from "@/src/prices/types";

/**
 * Units of each supported currency per 1 unit of baseCurrency.
 * Example (base = EUR): { EUR: 1, USD: 1.08, RON: 4.97 }.
 */
export type CurrencyRateMap = Partial<Record<Currency, number>>;

export function formatMoney(value: number, currency = "EUR", digits = 2): string {
  const code = currency.trim().toUpperCase() || "EUR";
  try {
    return new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency: code,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(value);
  } catch {
    return `${value.toFixed(digits)} ${code}`;
  }
}

export function formatEur(value: number, digits = 2): string {
  return formatMoney(value, "EUR", digits);
}

export function formatPct(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

export function formatUnits(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return value.toLocaleString("en-IE", { maximumFractionDigits: 8 });
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

/** Convert an amount into the base currency using the live quote's implied rate. */
export function amountInBase(
  amount: number,
  currency: string,
  baseCurrency: string,
  quote?: { lastPrice: number; currency: string; priceEur: number } | null,
): number | null {
  const code = currency.trim().toUpperCase();
  const base = baseCurrency.trim().toUpperCase() || "EUR";
  if (!Number.isFinite(amount)) return null;
  if (!code || code === base) return amount;
  if (!quote || !(quote.lastPrice > 0) || !Number.isFinite(quote.priceEur)) return null;
  if (quote.currency.trim().toUpperCase() !== code) return null;
  return (amount * quote.priceEur) / quote.lastPrice;
}

/**
 * Build a map of (units of currency per 1 unit of baseCurrency) for all supported currencies.
 * Prefers live FX rates (which store inverted rates: amount_in_CUR * rate = amount_in_base),
 * and falls back to implied rates from stored quotes if live FX is unavailable.
 */
export function buildDisplayFxRates(
  baseCurrency: string,
  fxRates?: FxRates | null,
  quotes?: readonly Pick<PriceQuote, "currency" | "lastPrice" | "priceEur">[],
): CurrencyRateMap {
  const base = baseCurrency.trim().toUpperCase() || "EUR";
  const map: CurrencyRateMap = {};
  if (isCurrency(base)) {
    map[base] = 1;
  }

  for (const code of SUPPORTED_CURRENCIES) {
    if (code === base) {
      map[code] = 1;
      continue;
    }
    const inverted = fxRates?.rates[code];
    if (inverted != null && Number.isFinite(inverted) && inverted > 0) {
      map[code] = 1 / inverted;
    }
  }

  if (quotes) {
    for (const quote of quotes) {
      const code = quote.currency.trim().toUpperCase();
      if (!isCurrency(code) || map[code] != null) continue;
      if (quote.lastPrice > 0 && quote.priceEur > 0) {
        map[code] = quote.lastPrice / quote.priceEur;
      }
    }
  }

  return map;
}

export interface ConvertedCurrencyValue {
  currency: string;
  amount: number;
}

/**
 * Convert an amount into the primary currency plus all supported currencies (RON, EUR, USD).
 * Ordering: primary currency first, then baseCurrency (if different), then remaining supported currencies.
 */
export function convertToAllCurrencies({
  amount,
  currency,
  baseCurrency,
  baseAmount,
  fxRates,
}: {
  amount: number;
  currency: string;
  baseCurrency: string;
  baseAmount?: number | null;
  fxRates?: CurrencyRateMap | null;
}): ConvertedCurrencyValue[] {
  if (!Number.isFinite(amount)) return [];
  const base = baseCurrency.trim().toUpperCase() || "EUR";
  const primary = currency.trim().toUpperCase() || base;

  let resolvedBase: number | null = null;
  if (primary === base) {
    resolvedBase = amount;
  } else if (baseAmount != null && Number.isFinite(baseAmount)) {
    resolvedBase = baseAmount;
  } else if (isCurrency(primary)) {
    const rate = fxRates?.[primary];
    if (rate != null && Number.isFinite(rate) && rate > 0) {
      resolvedBase = amount / rate;
    }
  }

  const orderedCodes: string[] = [primary];
  if (!orderedCodes.includes(base)) {
    orderedCodes.push(base);
  }
  for (const code of SUPPORTED_CURRENCIES) {
    if (!orderedCodes.includes(code)) {
      orderedCodes.push(code);
    }
  }

  const results: ConvertedCurrencyValue[] = [];
  for (const code of orderedCodes) {
    if (code === primary) {
      results.push({ currency: code, amount });
      continue;
    }
    if (resolvedBase == null) continue;
    if (code === base) {
      results.push({ currency: code, amount: resolvedBase });
      continue;
    }
    if (isCurrency(code)) {
      const rate = fxRates?.[code];
      if (rate != null && Number.isFinite(rate) && rate > 0) {
        results.push({ currency: code, amount: resolvedBase * rate });
      }
    }
  }

  return results;
}

/** Format an amount in all available supported currencies joined with " · ". */
export function formatAllCurrencies(
  options: Parameters<typeof convertToAllCurrencies>[0] & { digits?: number },
): string {
  const { digits = 2, ...rest } = options;
  const entries = convertToAllCurrencies(rest);
  if (entries.length === 0) {
    return formatMoney(options.amount, options.currency || options.baseCurrency, digits);
  }
  return entries
    .map((entry) => formatMoney(entry.amount, entry.currency, digits))
    .join(" · ");
}
