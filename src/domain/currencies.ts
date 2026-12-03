export const SUPPORTED_CURRENCIES = ["RON", "EUR", "USD"] as const;

export type Currency = (typeof SUPPORTED_CURRENCIES)[number];

export function isCurrency(value: string): value is Currency {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(value);
}

export class UnsupportedCurrencyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedCurrencyError";
  }
}

export function parseCurrency(value: unknown, label = "Currency"): Currency {
  const code = String(value ?? "").trim().toUpperCase();
  if (isCurrency(code)) return code;
  throw new UnsupportedCurrencyError(`${label} must be RON, EUR, or USD.`);
}
