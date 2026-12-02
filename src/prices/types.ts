import type { Component, ComponentType, PriceQuote } from "@/src/domain/types";

export interface RawPrice {
  ticker: string;
  price: number;
  currency: string;
  source: string;
  /** Optional series for indicators (e.g. BTC 200DMA). Oldest → newest. */
  history?: number[];
}

export interface PriceProvider {
  readonly id: string;
  /** Whether this provider can fetch the given component. */
  supports(component: Pick<Component, "type" | "ticker">): boolean;
  fetchPrice(component: Pick<Component, "type" | "ticker" | "name" | "currency">): Promise<RawPrice>;
}

export interface FxRates {
  base: string;
  rates: Record<string, number>;
  fetchedAt: string;
}

export interface FxProvider {
  /** Rates such that `amountInCurrency * rates[currency] = amountInBase`. */
  getRates(baseCurrency: string): Promise<FxRates>;
}

export interface PriceRefreshResult {
  quotes: PriceQuote[];
  errors: Array<{ component: string; message: string }>;
  fxFetchedAt: string;
  /** BTC 200-day average in native quote currency, if available. */
  bitcoinAverage200d?: number;
}

export function providerForType(type: ComponentType): "yahoo" | "coingecko" {
  return type === "crypto" ? "coingecko" : "yahoo";
}
