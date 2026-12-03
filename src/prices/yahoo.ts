import type { Component } from "@/src/domain/types";
import { TtlCache } from "./cache";
import type { FetchLike } from "./fx";
import type { PriceProvider, RawPrice } from "./types";

/**
 * Exchange suffixes used by brokers (Trading 212 and similar) that the
 * Yahoo chart API rejects. Values are the Yahoo suffix; "" means no suffix.
 * Real Yahoo suffixes (.L, .PA, .AS, .DE, …) are left unchanged.
 */
const BROKER_SUFFIX_TO_YAHOO: Record<string, string> = {
  UK: "L",
  GB: "L",
  FR: "PA",
  US: "",
};

/** Rewrite a broker ticker into the symbol Yahoo Finance actually lists. */
export function toYahooSymbol(ticker: string): string {
  const trimmed = ticker.trim();
  const dot = trimmed.lastIndexOf(".");
  if (dot <= 0 || dot === trimmed.length - 1) return trimmed;
  const mapped = BROKER_SUFFIX_TO_YAHOO[trimmed.slice(dot + 1).toUpperCase()];
  if (mapped === undefined) return trimmed;
  const base = trimmed.slice(0, dot).toUpperCase();
  return mapped ? `${base}.${mapped}` : base;
}

/**
 * Yahoo Finance chart API for stocks / ETFs / index funds.
 * Swap this class if you add another equities provider.
 */
export class YahooFinanceProvider implements PriceProvider {
  readonly id = "yahoo";
  private readonly cache = new TtlCache<RawPrice>(10 * 60 * 1000);

  constructor(
    private readonly fetchFn: FetchLike = fetch,
    private readonly endpoint = "https://query1.finance.yahoo.com/v8/finance/chart",
  ) {}

  supports(component: Pick<Component, "type" | "ticker">): boolean {
    return (
      component.type !== "crypto" &&
      Boolean(component.ticker && component.ticker.trim())
    );
  }

  async fetchPrice(
    component: Pick<Component, "type" | "ticker" | "name" | "currency">,
  ): Promise<RawPrice> {
    const ticker = component.ticker.trim();
    const cached = this.cache.get(ticker);
    if (cached) return cached;

    const symbol = toYahooSymbol(ticker);
    const url = `${this.endpoint}/${encodeURIComponent(symbol)}?interval=1d&range=5d`;
    const res = await this.fetchFn(url, {
      headers: { "User-Agent": "portfolio-rebalancer/0.1" },
    });
    if (!res.ok) {
      throw new Error(`Yahoo Finance HTTP ${res.status} for ${symbolLabel(ticker, symbol)}`);
    }

    const data = (await res.json()) as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            currency?: string;
            symbol?: string;
          };
          indicators?: {
            quote?: Array<{ close?: Array<number | null> }>;
          };
        }>;
        error?: { description?: string };
      };
    };

    const result = data.chart?.result?.[0];
    const meta = result?.meta;
    const price = meta?.regularMarketPrice;
    if (price == null || !(price > 0)) {
      const desc = data.chart?.error?.description ?? "no price in response";
      throw new Error(`Yahoo Finance: ${desc} (${symbolLabel(ticker, symbol)})`);
    }

    const closes =
      result?.indicators?.quote?.[0]?.close?.filter(
        (v): v is number => typeof v === "number" && v > 0,
      ) ?? [];

    const raw: RawPrice = {
      ticker,
      price,
      currency: (meta?.currency ?? component.currency ?? "USD").toUpperCase(),
      source: this.id,
      history: closes,
    };
    this.cache.set(ticker, raw);
    return raw;
  }
}

function symbolLabel(ticker: string, symbol: string): string {
  return symbol === ticker ? ticker : `${ticker} → ${symbol}`;
}
