import { describe, expect, it } from "vitest";
import { amountInBase, formatEur, formatMoney } from "./format";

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
