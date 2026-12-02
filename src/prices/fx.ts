import { TtlCache } from "./cache";
import type { FxProvider, FxRates } from "./types";

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

/**
 * Frankfurter (ECB) FX rates.
 * API returns rates as: 1 base = rates[currency] quote.
 * We invert so callers multiply quote-currency amounts by rates[currency] to get base.
 */
export class FrankfurterFxProvider implements FxProvider {
  private readonly cache = new TtlCache<FxRates>(15 * 60 * 1000);

  constructor(
    private readonly fetchFn: FetchLike = fetch,
    private readonly endpoint = "https://api.frankfurter.app",
  ) {}

  async getRates(baseCurrency: string): Promise<FxRates> {
    const base = baseCurrency.toUpperCase();
    const cached = this.cache.get(base);
    if (cached) return cached;

    const url = `${this.endpoint}/latest?from=${encodeURIComponent(base)}`;
    const res = await this.fetchFn(url);
    if (!res.ok) {
      throw new Error(`FX fetch failed (${res.status}) from Frankfurter`);
    }
    const data = (await res.json()) as {
      base: string;
      rates: Record<string, number>;
    };

    // Invert: amount_in_CUR * inverted[CUR] = amount_in_base
    const inverted: Record<string, number> = { [base]: 1 };
    for (const [cur, rate] of Object.entries(data.rates ?? {})) {
      if (rate > 0) inverted[cur.toUpperCase()] = 1 / rate;
    }

    const fx: FxRates = {
      base,
      rates: inverted,
      fetchedAt: new Date().toISOString(),
    };
    this.cache.set(base, fx);
    return fx;
  }
}

export function convertToBase(
  amount: number,
  currency: string,
  fx: FxRates,
): number {
  const cur = currency.toUpperCase();
  if (cur === fx.base.toUpperCase()) return amount;
  const rate = fx.rates[cur];
  if (rate == null || !(rate > 0)) {
    throw new Error(`No FX rate for ${cur} → ${fx.base}`);
  }
  return amount * rate;
}
