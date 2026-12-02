import type { Component } from "@/src/domain/types";
import { TtlCache } from "./cache";
import type { FetchLike } from "./fx";
import type { PriceProvider, RawPrice } from "./types";

/**
 * CoinGecko simple price + market chart for crypto.
 * `component.ticker` should be the CoinGecko id (e.g. "bitcoin").
 */
export class CoinGeckoProvider implements PriceProvider {
  readonly id = "coingecko";
  private readonly cache = new TtlCache<RawPrice>(10 * 60 * 1000);

  constructor(
    private readonly fetchFn: FetchLike = fetch,
    private readonly endpoint = "https://api.coingecko.com/api/v3",
  ) {}

  supports(component: Pick<Component, "type" | "ticker">): boolean {
    return (
      component.type === "crypto" &&
      Boolean(component.ticker && component.ticker.trim())
    );
  }

  async fetchPrice(
    component: Pick<Component, "type" | "ticker" | "name" | "currency">,
  ): Promise<RawPrice> {
    const id = component.ticker.trim().toLowerCase();
    const vs = (component.currency || "usd").toLowerCase();
    const cacheKey = `${id}:${vs}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const priceUrl =
      `${this.endpoint}/simple/price?ids=${encodeURIComponent(id)}` +
      `&vs_currencies=${encodeURIComponent(vs)}`;
    const priceRes = await this.fetchFn(priceUrl, {
      headers: { Accept: "application/json" },
    });
    if (!priceRes.ok) {
      throw new Error(`CoinGecko HTTP ${priceRes.status} for ${id}`);
    }
    const priceJson = (await priceRes.json()) as Record<
      string,
      Record<string, number>
    >;
    const price = priceJson[id]?.[vs];
    if (price == null || !(price > 0)) {
      throw new Error(`CoinGecko: no price for ${id} in ${vs}`);
    }

    let history: number[] | undefined;
    try {
      history = await this.fetchDailyCloses(id, vs, 200);
    } catch {
      history = undefined;
    }

    const raw: RawPrice = {
      ticker: id,
      price,
      currency: vs.toUpperCase(),
      source: this.id,
      history,
    };
    this.cache.set(cacheKey, raw);
    return raw;
  }

  async fetchDailyCloses(
    id: string,
    vsCurrency: string,
    days: number,
  ): Promise<number[]> {
    const url =
      `${this.endpoint}/coins/${encodeURIComponent(id)}/market_chart` +
      `?vs_currency=${encodeURIComponent(vsCurrency)}&days=${days}`;
    const res = await this.fetchFn(url, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error(`CoinGecko market_chart HTTP ${res.status}`);
    }
    const data = (await res.json()) as { prices?: Array<[number, number]> };
    return (data.prices ?? [])
      .map(([, p]) => p)
      .filter((p) => typeof p === "number" && p > 0);
  }
}

export function averageLast(values: number[], window: number): number | null {
  if (values.length === 0) return null;
  const slice = values.slice(-window);
  if (slice.length === 0) return null;
  const sum = slice.reduce((a, b) => a + b, 0);
  return sum / slice.length;
}
