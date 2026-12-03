import type { Component, PriceQuote } from "@/src/domain/types";
import { averageLast } from "./coingecko";
import { convertToBase } from "./fx";
import type { FxProvider, PriceProvider, PriceRefreshResult } from "./types";

export interface PriceRefreshServiceOptions {
  providers: PriceProvider[];
  fx: FxProvider;
  baseCurrency?: string;
  now?: () => Date;
}

/**
 * Fetches prices via the first supporting provider, converts to base currency.
 * Never invents prices: failures become status "error" with a clear message.
 * Existing quotes are not silently reused here — callers decide whether to
 * keep a previous quote labeled stale.
 */
export class PriceRefreshService {
  private readonly providers: PriceProvider[];
  private readonly fx: FxProvider;
  private readonly baseCurrency: string;
  private readonly now: () => Date;

  constructor(options: PriceRefreshServiceOptions) {
    this.providers = options.providers;
    this.fx = options.fx;
    this.baseCurrency = (options.baseCurrency ?? "EUR").toUpperCase();
    this.now = options.now ?? (() => new Date());
  }

  async refresh(components: Component[]): Promise<PriceRefreshResult> {
    const fxRates = await this.fx.getRates(this.baseCurrency);
    const quotes: PriceQuote[] = [];
    const errors: PriceRefreshResult["errors"] = [];
    let bitcoinAverage200d: number | undefined;
    const updatedAt = this.now().toISOString();

    for (const component of components) {
      const provider = this.providers.find((p) => p.supports(component));
      if (!provider) {
        const message = `No price provider for type=${component.type} ticker=${component.ticker}`;
        errors.push({ component: component.name, message });
        quotes.push({
          component: component.name,
          lastPrice: 0,
          currency: component.currency,
          priceEur: 0,
          source: "none",
          updatedAt,
          status: "error",
        });
        continue;
      }

      try {
        const raw = await provider.fetchPrice(component);
        const priceEur = convertToBase(raw.price, raw.currency, fxRates);
        quotes.push({
          component: component.name,
          lastPrice: raw.price,
          currency: raw.currency,
          priceEur,
          source: raw.source,
          updatedAt,
          status: "ok",
        });

        if (
          component.type === "crypto" &&
          component.ticker.toLowerCase() === "bitcoin" &&
          raw.history &&
          raw.history.length > 0
        ) {
          const avg = averageLast(raw.history, 200);
          if (avg != null) {
            bitcoinAverage200d = convertToBase(avg, raw.currency, fxRates);
          }
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown price fetch error";
        errors.push({ component: component.name, message });
        quotes.push({
          component: component.name,
          lastPrice: 0,
          currency: component.currency,
          priceEur: 0,
          source: provider.id,
          updatedAt,
          status: "error",
        });
      }
    }

    return {
      quotes,
      errors,
      fxFetchedAt: fxRates.fetchedAt,
      bitcoinAverage200d,
    };
  }
}

/** Merge a successful refresh with previous quotes: keep prior value labeled stale on error. */
export function mergeWithPreviousPrices(
  refreshed: PriceQuote[],
  previous: PriceQuote[],
): PriceQuote[] {
  const prev = new Map(previous.map((p) => [p.component, p]));
  return refreshed.map((q) => {
    if (q.status !== "error") return q;
    const old = prev.get(q.component);
    if (!old || !(old.priceEur > 0)) return q;
    return {
      ...old,
      status: "stale",
      source: `${old.source} (stale; refresh failed)`,
      // keep old updatedAt so UI can show when it was last good
    };
  });
}

export function applyManualPrice(
  component: string,
  priceInBase: number,
  previous: PriceQuote[],
  now = new Date(),
  baseCurrency = "EUR",
): PriceQuote[] {
  const currency = baseCurrency.trim().toUpperCase() || "EUR";
  const others = previous.filter((p) => p.component !== component);
  return [
    ...others,
    {
      component,
      lastPrice: priceInBase,
      currency,
      priceEur: priceInBase,
      source: "manual",
      updatedAt: now.toISOString(),
      status: "manual",
    },
  ];
}
