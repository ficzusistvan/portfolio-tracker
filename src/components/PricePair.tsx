"use client";

import { formatMoney } from "@/src/lib/format";

export function PricePair({
  amount,
  currency,
  baseAmount,
  baseCurrency,
}: {
  amount: number;
  currency: string;
  baseAmount?: number | null;
  baseCurrency: string;
}) {
  const code = currency.trim().toUpperCase();
  const base = baseCurrency.trim().toUpperCase() || "EUR";
  const native = formatMoney(amount, code || base);
  const showBase =
    baseAmount != null && Number.isFinite(baseAmount) && Boolean(code) && code !== base;

  return (
    <span className="tabular-nums">
      <span className="block">{native}</span>
      {showBase ? (
        <span className="block text-[var(--muted)]">{formatMoney(baseAmount, base)}</span>
      ) : null}
    </span>
  );
}
