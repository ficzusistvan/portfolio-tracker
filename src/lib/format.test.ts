import { describe, expect, it } from "vitest";
import {
  amountInBase,
  buildDisplayFxRates,
  convertToAllCurrencies,
  formatAllCurrencies,
  formatEur,
  formatMoney,
} from "./format";

describe("formatMoney", () => {
  it("uses the euro sign for EUR amounts", () => {
    expect(formatEur(130.3)).toBe("€130.30");
    expect(formatMoney(130.3, "eur")).toBe("€130.30");
  });

  it("does not use the euro sign for other currencies", () => {
    expect(formatMoney(58.31, "RON")).toBe("RON\u00a058.31");
    expect(formatMoney(41.2239, "RON")).toBe("RON\u00a041.22");
    expect(formatMoney(59489, "USD")).toBe("US$59,489.00");
  });

  it("falls back when the currency code is not valid", () => {
    expect(formatMoney(12.5, "not-a-currency")).toBe("12.50 NOT-A-CURRENCY");
  });
});

describe("amountInBase", () => {
  const ronQuote = { lastPrice: 58.31, currency: "RON", priceEur: 10.92 };

  it("returns the same amount when the currency is already the base", () => {
    expect(amountInBase(130.52, "EUR", "EUR", null)).toBe(130.52);
  });

  it("converts with the quote's rate into the base currency", () => {
    expect(amountInBase(58.31, "RON", "EUR", ronQuote)).toBeCloseTo(10.92);
    expect(amountInBase(41.22, "ron", "eur", ronQuote)).toBeCloseTo((41.22 * 10.92) / 58.31);
  });

  it("returns null when the quote cannot convert that currency", () => {
    expect(amountInBase(10, "USD", "EUR", ronQuote)).toBeNull();
    expect(amountInBase(10, "RON", "EUR", null)).toBeNull();
  });
});

describe("multi-currency display helpers", () => {
  it("builds units-per-base rates from live FX and falls back to quote-implied rates", () => {
    const rates = buildDisplayFxRates(
      "EUR",
      {
        base: "EUR",
        rates: { EUR: 1, USD: 1 / 1.1 },
        fetchedAt: "2024-01-01T00:00:00Z",
      },
      [{ currency: "RON", lastPrice: 50, priceEur: 10 }],
    );
    expect(rates.EUR).toBe(1);
    expect(rates.USD).toBeCloseTo(1.1);
    expect(rates.RON).toBeCloseTo(5);
  });

  it("converts any amount into all 3 supported currencies with primary first", () => {
    const fxRates = { EUR: 1, USD: 1.1, RON: 5 };

    const fromEur = convertToAllCurrencies({
      amount: 100,
      currency: "EUR",
      baseCurrency: "EUR",
      fxRates,
    });
    expect(fromEur.map((e) => e.currency)).toEqual(["EUR", "RON", "USD"]);
    expect(fromEur[0].amount).toBeCloseTo(100);
    expect(fromEur[1].amount).toBeCloseTo(500);
    expect(fromEur[2].amount).toBeCloseTo(110);

    const fromUsd = convertToAllCurrencies({
      amount: 110,
      currency: "USD",
      baseAmount: 100,
      baseCurrency: "EUR",
      fxRates,
    });
    expect(fromUsd.map((e) => e.currency)).toEqual(["USD", "EUR", "RON"]);
    expect(fromUsd[0].amount).toBeCloseTo(110);
    expect(fromUsd[1].amount).toBeCloseTo(100);
    expect(fromUsd[2].amount).toBeCloseTo(500);

    const fromRonNoBase = convertToAllCurrencies({
      amount: 500,
      currency: "RON",
      baseCurrency: "EUR",
      fxRates,
    });
    expect(fromRonNoBase.map((e) => e.currency)).toEqual(["RON", "EUR", "USD"]);
    expect(fromRonNoBase[1].amount).toBeCloseTo(100);
    expect(fromRonNoBase[2].amount).toBeCloseTo(110);
  });

  it("formats all 3 currencies into a compact summary string", () => {
    const text = formatAllCurrencies({
      amount: 100,
      currency: "EUR",
      baseCurrency: "EUR",
      fxRates: { EUR: 1, RON: 5, USD: 1.1 },
    });
    expect(text).toBe("€100.00 · RON\u00a0500.00 · US$110.00");
  });
});
