"use client";

import type { AllocationRow, PriceQuote } from "@/src/domain/types";
import { formatEur, formatPct, formatUnits } from "@/src/lib/format";

export function AllocationTable({
  rows,
  prices,
}: {
  rows: AllocationRow[];
  prices: PriceQuote[];
}) {
  const statusByName = new Map(prices.map((p) => [p.component, p.status]));

  return (
    <div className="surface overflow-x-auto rounded-xl">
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
            <th className="px-3 py-3 font-medium">EUR to target</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const status = statusByName.get(row.component);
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
                  <div className="font-medium">{row.component}</div>
                  {status && status !== "ok" && (
                    <div className="text-xs text-[var(--danger)]">
                      price: {status}
                    </div>
                  )}
                </td>
                <td className="px-3 py-2.5 tabular-nums">
                  {formatUnits(row.units)}
                </td>
                <td className="px-3 py-2.5 tabular-nums">
                  {formatEur(row.priceEur)}
                </td>
                <td className="px-3 py-2.5 tabular-nums">
                  {formatEur(row.valueEur)}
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
                  {formatEur(row.eurToTarget)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
