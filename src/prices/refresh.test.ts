import { describe, expect, it, vi } from "vitest";
import type { Component } from "@/src/domain/types";
import { averageLast, CoinGeckoProvider } from "./coingecko";
import { convertToBase, FrankfurterFxProvider } from "./fx";
import {
  applyManualPrice,
  mergeWithPreviousPrices,
  PriceRefreshService,
} from "./refresh";
import type { FxProvider, PriceProvider, RawPrice } from "./types";
import { toYahooSymbol, YahooFinanceProvider } from "./yahoo";

const sampleComponents: Component[] = [
  {
    name: "World",
    type: "etf",
    ticker: "IWDA.AS",
    currency: "EUR",
    broker: "",
    group: "",
    targetPercent: 85,
    fractional: false,
  },
  {
    name: "Bitcoin",
    type: "crypto",
    ticker: "bitcoin",
    currency: "USD",
    broker: "",
    group: "",
    targetPercent: 15,
    fractional: true,
  },
];

function mockFetch(handler: (url: string) => unknown): typeof fetch {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const body = handler(url);
    if (body instanceof Error) throw body;
    if (
      body &&
      typeof body === "object" &&
      "status" in body &&
      typeof (body as { status: unknown }).status === "number"
    ) {
      const status = (body as { status: number }).status;
      return new Response(JSON.stringify((body as { json?: unknown }).json ?? {}), {
        status,
      });
    }
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
}

describe("FX", () => {
  it("converts using inverted Frankfurter rates", async () => {
    const fetchFn = mockFetch(() => ({
      base: "EUR",
      rates: { USD: 1.1, HUF: 400 },
    }));
    const fx = new FrankfurterFxProvider(fetchFn);
    const rates = await fx.getRates("EUR");
    expect(convertToBase(110, "USD", rates)).toBeCloseTo(100);
    expect(convertToBase(400, "HUF", rates)).toBeCloseTo(1);
    expect(convertToBase(50, "EUR", rates)).toBe(50);
  });

  it("caches FX responses", async () => {
    const fetchFn = mockFetch(() => ({ base: "EUR", rates: { USD: 1 } }));
    const fx = new FrankfurterFxProvider(fetchFn);
    await fx.getRates("EUR");
    await fx.getRates("EUR");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe("toYahooSymbol", () => {
  it("maps broker suffixes Yahoo does not list", () => {
    expect(toYahooSymbol("RBOT.UK")).toBe("RBOT.L");
    expect(toYahooSymbol("IUHC.UK")).toBe("IUHC.L");
    expect(toYahooSymbol("C40.FR")).toBe("C40.PA");
    expect(toYahooSymbol("LTC.US")).toBe("LTC");
    expect(toYahooSymbol("rbot.uk")).toBe("RBOT.L");
  });

  it("leaves Yahoo symbols and class shares unchanged", () => {
    expect(toYahooSymbol("IWDA.AS")).toBe("IWDA.AS");
    expect(toYahooSymbol("CSPX.L")).toBe("CSPX.L");
    expect(toYahooSymbol("TVBETETF.RO")).toBe("TVBETETF.RO");
    expect(toYahooSymbol("BRK.B")).toBe("BRK.B");
    expect(toYahooSymbol("bitcoin")).toBe("bitcoin");
  });
});

describe("YahooFinanceProvider", () => {
  it("parses chart meta price", async () => {
    const fetchFn = mockFetch(() => ({
      chart: {
        result: [
          {
            meta: { regularMarketPrice: 90.5, currency: "EUR", symbol: "IWDA.AS" },
            indicators: { quote: [{ close: [88, 89, 90.5] }] },
          },
        ],
      },
    }));
    const provider = new YahooFinanceProvider(fetchFn);
    const raw = await provider.fetchPrice(sampleComponents[0]);
    expect(raw.price).toBe(90.5);
    expect(raw.currency).toBe("EUR");
    expect(raw.source).toBe("yahoo");
    expect(fetchFn).toHaveBeenCalledWith(
      expect.stringContaining("/IWDA.AS?"),
      expect.anything(),
    );
  });

  it("requests the Yahoo symbol for a broker ticker", async () => {
    const fetchFn = mockFetch(() => ({
      chart: {
        result: [
          {
            meta: { regularMarketPrice: 19.08, currency: "USD", symbol: "RBOT.L" },
          },
        ],
      },
    }));
    const provider = new YahooFinanceProvider(fetchFn);
    const raw = await provider.fetchPrice({
      ...sampleComponents[0],
      ticker: "RBOT.UK",
      currency: "USD",
    });
    expect(raw.ticker).toBe("RBOT.UK");
    expect(raw.price).toBe(19.08);
    expect(fetchFn).toHaveBeenCalledWith(
      expect.stringContaining("/RBOT.L?"),
      expect.anything(),
    );
  });

  it("throws clearly when price is missing", async () => {
    const fetchFn = mockFetch(() => ({
      chart: { result: [{ meta: {} }], error: { description: "Not found" } },
    }));
    const provider = new YahooFinanceProvider(fetchFn);
    await expect(provider.fetchPrice(sampleComponents[0])).rejects.toThrow(
      /Yahoo Finance/,
    );
  });
});

describe("CoinGeckoProvider", () => {
  it("fetches simple price and history", async () => {
    const fetchFn = mockFetch((url) => {
      if (url.includes("simple/price")) {
        return { bitcoin: { usd: 50000 } };
      }
      if (url.includes("market_chart")) {
        return {
          prices: Array.from({ length: 200 }, (_, i) => [i, 40000 + i]),
        };
      }
      return {};
    });
    const provider = new CoinGeckoProvider(fetchFn);
    const raw = await provider.fetchPrice(sampleComponents[1]);
    expect(raw.price).toBe(50000);
    expect(raw.history?.length).toBe(200);
  });
});

describe("averageLast", () => {
  it("averages the last N values", () => {
    expect(averageLast([1, 2, 3, 4], 2)).toBeCloseTo(3.5);
    expect(averageLast([], 200)).toBeNull();
  });
});

describe("PriceRefreshService", () => {
  it("builds EUR quotes and reports errors without inventing prices", async () => {
    const yahoo: PriceProvider = {
      id: "yahoo",
      supports: (c) => c.type !== "crypto",
      fetchPrice: async () =>
        ({
          ticker: "IWDA.AS",
          price: 100,
          currency: "EUR",
          source: "yahoo",
        }) satisfies RawPrice,
    };
    const gecko: PriceProvider = {
      id: "coingecko",
      supports: (c) => c.type === "crypto",
      fetchPrice: async () => {
        throw new Error("CoinGecko down");
      },
    };
    const fx: FxProvider = {
      getRates: async () => ({
        base: "EUR",
        rates: { EUR: 1, USD: 0.9 },
        fetchedAt: "2024-01-01T00:00:00Z",
      }),
    };

    const service = new PriceRefreshService({
      providers: [yahoo, gecko],
      fx,
      now: () => new Date("2024-01-02T00:00:00Z"),
    });
    const result = await service.refresh(sampleComponents);

    expect(result.quotes.find((q) => q.component === "World")?.status).toBe(
      "ok",
    );
    expect(result.quotes.find((q) => q.component === "World")?.priceEur).toBe(
      100,
    );
    const btc = result.quotes.find((q) => q.component === "Bitcoin")!;
    expect(btc.status).toBe("error");
    expect(btc.priceEur).toBe(0);
    expect(result.errors[0].message).toMatch(/CoinGecko down/);
  });

  it("labels previous quotes as stale instead of silent reuse", () => {
    const refreshed = [
      {
        component: "World",
        lastPrice: 0,
        currency: "EUR",
        priceEur: 0,
        source: "yahoo",
        updatedAt: "2024-01-02T00:00:00Z",
        status: "error" as const,
      },
    ];
    const previous = [
      {
        component: "World",
        lastPrice: 90,
        currency: "EUR",
        priceEur: 90,
        source: "yahoo",
        updatedAt: "2024-01-01T00:00:00Z",
        status: "ok" as const,
      },
    ];
    const merged = mergeWithPreviousPrices(refreshed, previous);
    expect(merged[0].status).toBe("stale");
    expect(merged[0].priceEur).toBe(90);
    expect(merged[0].source).toMatch(/stale/);
  });

  it("applies manual prices with manual status and configured baseCurrency", () => {
    const next = applyManualPrice(
      "World",
      95,
      [],
      new Date("2024-01-03T00:00:00Z"),
      "USD",
    );
    expect(next[0].status).toBe("manual");
    expect(next[0].priceEur).toBe(95);
    expect(next[0].currency).toBe("USD");
    expect(next[0].source).toBe("manual");
  });
});
