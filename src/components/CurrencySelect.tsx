"use client";

import {
  SUPPORTED_CURRENCIES,
  isCurrency,
  type Currency,
} from "@/src/domain/currencies";

export function CurrencySelect({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (currency: Currency) => void;
  className?: string;
}) {
  const current = value.trim().toUpperCase();
  const known = isCurrency(current);

  return (
    <select
      className={className}
      value={known ? current : value}
      onChange={(e) => {
        const next = e.target.value.toUpperCase();
        if (isCurrency(next)) onChange(next);
      }}
    >
      {!known && value ? <option value={value}>{value}</option> : null}
      {SUPPORTED_CURRENCIES.map((code) => (
        <option key={code} value={code}>
          {code}
        </option>
      ))}
    </select>
  );
}
