"use client";

import {
  convertToAllCurrencies,
  formatMoney,
  type CurrencyRateMap,
} from "@/src/lib/format";

export function PricePair({
  amount,
  currency,
  baseAmount,
  baseCurrency,
  fxRates,
  layout = "stack",
  primaryClassName = "",
  secondaryClassName = "text-xs text-[var(--muted)]",
}: {
  amount: number;
  currency: string;
  baseAmount?: number | null;
  baseCurrency: string;
  fxRates?: CurrencyRateMap | null;
  layout?: "stack" | "inline";
  primaryClassName?: string;
  secondaryClassName?: string;
}) {
  const entries = convertToAllCurrencies({
    amount,
    currency,
    baseAmount,
    baseCurrency,
    fxRates,
  });

  if (entries.length === 0) return null;
  const [primary, ...secondary] = entries;

  if (layout === "inline") {
    return (
      <span className="tabular-nums">
        <span className={primaryClassName || "block"}>
          {formatMoney(primary.amount, primary.currency)}
        </span>
        {secondary.length > 0 ? (
          <span className={`block ${secondaryClassName}`}>
            {secondary
              .map((entry) => formatMoney(entry.amount, entry.currency))
              .join(" · ")}
          </span>
        ) : null}
      </span>
    );
  }

  return (
    <span className="tabular-nums">
      <span className={`block ${primaryClassName}`.trim()}>
        {formatMoney(primary.amount, primary.currency)}
      </span>
      {secondary.map((entry) => (
        <span key={entry.currency} className={`block ${secondaryClassName}`}>
          {formatMoney(entry.amount, entry.currency)}
        </span>
      ))}
    </span>
  );
}
