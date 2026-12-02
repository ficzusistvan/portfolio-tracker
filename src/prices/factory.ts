import { CoinGeckoProvider } from "./coingecko";
import { FrankfurterFxProvider, type FetchLike } from "./fx";
import { PriceRefreshService } from "./refresh";
import type { FxProvider, PriceProvider } from "./types";
import { YahooFinanceProvider } from "./yahoo";

export function createDefaultPriceProviders(
  fetchFn: FetchLike = fetch,
): PriceProvider[] {
  return [
    new YahooFinanceProvider(fetchFn),
    new CoinGeckoProvider(fetchFn),
  ];
}

export function createDefaultFxProvider(
  fetchFn: FetchLike = fetch,
): FxProvider {
  return new FrankfurterFxProvider(fetchFn);
}

export function createPriceRefreshService(options?: {
  fetchFn?: FetchLike;
  baseCurrency?: string;
  providers?: PriceProvider[];
  fx?: FxProvider;
}): PriceRefreshService {
  const fetchFn = options?.fetchFn ?? fetch;
  return new PriceRefreshService({
    providers: options?.providers ?? createDefaultPriceProviders(fetchFn),
    fx: options?.fx ?? createDefaultFxProvider(fetchFn),
    baseCurrency: options?.baseCurrency ?? "EUR",
  });
}
