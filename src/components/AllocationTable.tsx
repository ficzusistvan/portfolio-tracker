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
    <>
      <ul className="space-y-2 md:hidden">
        {rows.map((row) => {
          const status = statusByName.get(row.component);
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
                  <p className="font-medium">{row.component}</p>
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
                <Stat label="Price" value={formatEur(row.priceEur)} />
                <Stat label="Value" value={formatEur(row.valueEur)} />
                <Stat label="Current" value={formatPct(row.currentPercent)} />
                <Stat label="Target" value={formatPct(row.targetPercent)} />
                <Stat label="EUR to target" value={formatEur(row.eurToTarget)} />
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
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[var(--muted)]">{label}</dt>
      <dd className="truncate tabular-nums">{value}</dd>
    </div>
  );
}
