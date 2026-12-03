"use client";

import type { ReactNode } from "react";
import type { AllocationRow, HoldingLot, PriceQuote } from "@/src/domain/types";
import { formatPct, formatUnits, type CurrencyRateMap } from "@/src/lib/format";
import { PricePair } from "@/src/components/PricePair";

export function AllocationTable({
  rows,
  prices,
  baseCurrency = "EUR",
  fxRates,
}: {
  rows: AllocationRow[];
  prices: PriceQuote[];
  baseCurrency?: string;
  fxRates?: CurrencyRateMap;
}) {
  const quoteByName = new Map(prices.map((p) => [p.component, p]));

  return (
    <>
      <ul className="space-y-2 md:hidden">
        {rows.map((row) => {
          const quote = quoteByName.get(row.component);
          const status = quote?.status;
          return (
            <li
              key={row.component}
              className={`surface rounded p-3 ${
                row.underTarget
                  ? "bg-[var(--under-bg)]/50"
                  : row.overTarget
                    ? "bg-[var(--over-bg)]/50"
                    : ""
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <PositionTitle row={row} />
                  {status && status !== "ok" && (
                    <p className="text-xs text-[var(--danger)]">price: {status}</p>
                  )}
                </div>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 text-xs tabular-nums ${
                    row.underTarget
                      ? "badge-under"
                      : row.overTarget
                        ? "badge-over"
                        : "bg-[var(--background-accent)]"
                  }`}
                >
                  {row.diffPp > 0 ? "+" : ""}
                  {formatPct(row.diffPp)}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                <Stat label="Units" value={formatUnits(row.units)} />
                <Stat
                  label="Price"
                  value={
                    <QuoteMoney
                      quote={quote}
                      nativeAmount={quote?.lastPrice ?? row.priceEur}
                      baseAmount={quote?.priceEur ?? row.priceEur}
                      baseCurrency={baseCurrency}
                      fxRates={fxRates}
                    />
                  }
                />
                <Stat
                  label="Value"
                  value={
                    <QuoteMoney
                      quote={quote}
                      nativeAmount={row.units * (quote?.lastPrice ?? row.priceEur)}
                      baseAmount={row.valueEur}
                      baseCurrency={baseCurrency}
                      fxRates={fxRates}
                    />
                  }
                />
                <Stat label="Current" value={formatPct(row.currentPercent)} />
                <Stat label="Target" value={formatPct(row.targetPercent)} />
                <Stat
                  label="To target"
                  value={
                    <PricePair
                      amount={row.eurToTarget}
                      currency={baseCurrency}
                      baseCurrency={baseCurrency}
                      fxRates={fxRates}
                    />
                  }
                />
              </dl>
            </li>
          );
        })}
      </ul>

    <div className="surface hidden overflow-x-auto rounded md:block">
      <table className="min-w-full text-left text-sm">
        <thead className="border-b border-[var(--border)] text-[var(--muted)]">
          <tr>
            <th className="px-3 py-3 font-medium">Component</th>
            <th className="px-3 py-3 font-medium">Units</th>
            <th className="px-3 py-3 font-medium">Price</th>
            <th className="px-3 py-3 font-medium">Value</th>
            <th className="px-3 py-3 font-medium">Current</th>
            <th className="px-3 py-3 font-medium">Target</th>
            <th className="px-3 py-3 font-medium">Diff</th>
            <th className="px-3 py-3 font-medium">To target</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const quote = quoteByName.get(row.component);
            const status = quote?.status;
            return (
              <tr
                key={row.component}
                className={`border-b border-[var(--border)]/70 ${
                  row.underTarget
                    ? "bg-[var(--under-bg)]/50"
                    : row.overTarget
                      ? "bg-[var(--over-bg)]/50"
                      : ""
                }`}
              >
                <td className="px-3 py-2.5">
                  <PositionTitle row={row} />
                  {status && status !== "ok" && (
                    <div className="text-xs text-[var(--danger)]">
                      price: {status}
                    </div>
                  )}
                </td>
                <td className="px-3 py-2.5 tabular-nums">
                  {formatUnits(row.units)}
                </td>
                <td className="px-3 py-2.5">
                  <QuoteMoney
                    quote={quote}
                    nativeAmount={quote?.lastPrice ?? row.priceEur}
                    baseAmount={quote?.priceEur ?? row.priceEur}
                    baseCurrency={baseCurrency}
                    fxRates={fxRates}
                  />
                </td>
                <td className="px-3 py-2.5">
                  <QuoteMoney
                    quote={quote}
                    nativeAmount={row.units * (quote?.lastPrice ?? row.priceEur)}
                    baseAmount={row.valueEur}
                    baseCurrency={baseCurrency}
                    fxRates={fxRates}
                  />
                </td>
                <td className="px-3 py-2.5 tabular-nums">
                  {formatPct(row.currentPercent)}
                </td>
                <td className="px-3 py-2.5 tabular-nums">
                  {formatPct(row.targetPercent)}
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs tabular-nums ${
                      row.underTarget
                        ? "badge-under"
                        : row.overTarget
                          ? "badge-over"
                          : "bg-[var(--background-accent)]"
                    }`}
                  >
                    {row.diffPp > 0 ? "+" : ""}
                    {formatPct(row.diffPp)}
                  </span>
                </td>
                <td className="px-3 py-2.5 tabular-nums">
                  <PricePair
                    amount={row.eurToTarget}
                    currency={baseCurrency}
                    baseCurrency={baseCurrency}
                    fxRates={fxRates}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
}

function QuoteMoney({
  quote,
  nativeAmount,
  baseAmount,
  baseCurrency,
  fxRates,
}: {
  quote: PriceQuote | undefined;
  nativeAmount: number;
  baseAmount: number;
  baseCurrency: string;
  fxRates?: CurrencyRateMap;
}) {
  if (!quote?.currency) {
    return (
      <PricePair
        amount={baseAmount}
        currency={baseCurrency}
        baseCurrency={baseCurrency}
        fxRates={fxRates}
      />
    );
  }
  return (
    <PricePair
      amount={nativeAmount}
      currency={quote.currency}
      baseAmount={baseAmount}
      baseCurrency={baseCurrency}
      fxRates={fxRates}
    />
  );
}

function PositionTitle({ row }: { row: AllocationRow }) {
  const shared = row.lots.length > 1 && row.ticker.trim();
  if (!shared) {
    return (
      <div className="min-w-0">
        <p className="font-medium">{row.component}</p>
        {row.group && <p className="text-xs text-[var(--muted)]">{row.group}</p>}
      </div>
    );
  }
  return (
    <div className="min-w-0">
      <p className="font-medium">{row.ticker}</p>
      <p className="text-xs text-[var(--muted)]">{lotsLabel(row.lots)}</p>
    </div>
  );
}

function lotsLabel(lots: HoldingLot[]): string {
  return lots
    .map((lot) => (lot.broker ? `${lot.component} (${lot.broker})` : lot.component))
    .join(" · ");
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[var(--muted)]">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
