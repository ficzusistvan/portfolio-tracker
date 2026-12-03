import { describe, expect, it } from "vitest";
import { parseCurrency } from "./currencies";

describe("parseCurrency", () => {
  it("accepts RON, EUR, and USD regardless of case", () => {
    expect(parseCurrency("ron")).toBe("RON");
    expect(parseCurrency(" Eur ")).toBe("EUR");
    expect(parseCurrency("USD")).toBe("USD");
  });

  it("rejects any other currency", () => {
    expect(() => parseCurrency("GBP")).toThrow(/RON, EUR, or USD/);
    expect(() => parseCurrency("")).toThrow(/RON, EUR, or USD/);
  });
});
