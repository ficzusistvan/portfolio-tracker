export function formatMoney(value: number, currency = "EUR", digits = 2): string {
  const code = currency.trim().toUpperCase() || "EUR";
  try {
    return new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency: code,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(value);
  } catch {
    return `${value.toFixed(digits)} ${code}`;
  }
}

export function formatEur(value: number, digits = 2): string {
  return formatMoney(value, "EUR", digits);
}

export function formatPct(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

export function formatUnits(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return value.toLocaleString("en-IE", { maximumFractionDigits: 8 });
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

/** Convert an amount into the base currency using the live quote's implied rate. */
export function amountInBase(
  amount: number,
  currency: string,
  baseCurrency: string,
  quote?: { lastPrice: number; currency: string; priceEur: number } | null,
): number | null {
  const code = currency.trim().toUpperCase();
  const base = baseCurrency.trim().toUpperCase() || "EUR";
  if (!Number.isFinite(amount)) return null;
  if (!code || code === base) return amount;
  if (!quote || !(quote.lastPrice > 0) || !Number.isFinite(quote.priceEur)) return null;
  if (quote.currency.trim().toUpperCase() !== code) return null;
  return (amount * quote.priceEur) / quote.lastPrice;
}
