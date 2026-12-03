"use client";

import type { ReactNode } from "react";
import { PricePair } from "@/src/components/PricePair";
import type { GroupAllocation as GroupRow } from "@/src/domain/groups";
import { formatPct, type CurrencyRateMap } from "@/src/lib/format";

export function GroupAllocation({
  groups,
  baseCurrency = "EUR",
  fxRates,
}: {
  groups: GroupRow[];
  baseCurrency?: string;
  fxRates?: CurrencyRateMap;
}) {
  if (groups.length === 0) return null;

  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-display text-xl tracking-tight">Groups</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Combined weight of components that share a group. Buys are still
          planned per component.
        </p>
      </div>

      <ul className="space-y-2 md:hidden">
        {groups.map((group) => (
          <li key={group.group} className="surface rounded p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">{group.group}</p>
                <p className="text-xs text-[var(--muted)]">
                  {group.componentCount}{" "}
                  {group.componentCount === 1 ? "component" : "components"}
                </p>
              </div>
              <Diff value={group.diffPp} under={group.underTarget} over={group.overTarget} />
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
              <Stat
                label="Value"
                value={
                  <PricePair
                    amount={group.valueEur}
                    currency={baseCurrency}
                    baseCurrency={baseCurrency}
                    fxRates={fxRates}
                  />
                }
              />
              <Stat label="Current" value={formatPct(group.currentPercent)} />
              <Stat label="Target" value={formatPct(group.targetPercent)} />
            </dl>
          </li>
        ))}
      </ul>

      <div className="surface hidden overflow-x-auto rounded md:block">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] text-[var(--muted)]">
            <tr>
              <th className="px-3 py-3 font-medium">Group</th>
              <th className="px-3 py-3 font-medium">Components</th>
              <th className="px-3 py-3 font-medium">Value</th>
              <th className="px-3 py-3 font-medium">Current</th>
              <th className="px-3 py-3 font-medium">Target</th>
              <th className="px-3 py-3 font-medium">Diff</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <tr key={group.group} className="border-b border-[var(--border)]/70">
                <td className="px-3 py-2.5 font-medium">{group.group}</td>
                <td className="px-3 py-2.5 tabular-nums">{group.componentCount}</td>
                <td className="px-3 py-2.5 tabular-nums">
                  <PricePair
                    amount={group.valueEur}
                    currency={baseCurrency}
                    baseCurrency={baseCurrency}
                    fxRates={fxRates}
                  />
                </td>
                <td className="px-3 py-2.5 tabular-nums">
                  {formatPct(group.currentPercent)}
                </td>
                <td className="px-3 py-2.5 tabular-nums">
                  {formatPct(group.targetPercent)}
                </td>
                <td className="px-3 py-2.5">
                  <Diff
                    value={group.diffPp}
                    under={group.underTarget}
                    over={group.overTarget}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Diff({
  value,
  under,
  over,
}: {
  value: number;
  under: boolean;
  over: boolean;
}) {
  return (
    <span
      className={`shrink-0 rounded px-1.5 py-0.5 text-xs tabular-nums ${
        under ? "badge-under" : over ? "badge-over" : "bg-[var(--background-accent)]"
      }`}
    >
      {value > 0 ? "+" : ""}
      {formatPct(value)}
    </span>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-[var(--muted)]">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
