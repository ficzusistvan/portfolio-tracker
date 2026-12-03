"use client";

import { useEffect, useMemo, useState } from "react";
import { CurrencySelect } from "@/src/components/CurrencySelect";
import { PricePair } from "@/src/components/PricePair";
import {
  buildGroupAllocation,
  compareComponentsByGroup,
  groupSectionKey,
  normalizeGroupName,
} from "@/src/domain/groups";
import { compareNames } from "@/src/domain/sort";
import type { Component, ComponentType, PriceQuote } from "@/src/domain/types";
import {
  sumTargetPercents,
  targetConflict,
  targetsSumTo100,
  validateComponentNames,
} from "@/src/domain/targets";
import { dedupeByTicker, rowIdentity, tickersInSeveralGroups } from "@/src/domain/ticker";
import { usePortfolio } from "@/src/hooks/usePortfolio";
import type { CurrencyRateMap } from "@/src/lib/format";

const TYPES: ComponentType[] = ["etf", "stock", "index_fund", "crypto"];

type DraftComponent = Component & { id: string };

function toDraft(component: Component): DraftComponent {
  return { ...component, group: component.group ?? "", id: crypto.randomUUID() };
}

function blankComponent(): DraftComponent {
  return toDraft({
    name: "",
    type: "etf",
    ticker: "",
    currency: "EUR",
    broker: "",
    group: "",
    targetPercent: 0,
    fractional: false,
  });
}

function withoutIds(rows: DraftComponent[]): Component[] {
  return rows.map(({ id: _id, ...component }) => component);
}

interface Section {
  key: string;
  label: string;
  items: Array<{ row: DraftComponent; index: number }>;
}

function sectionsFor(
  rows: DraftComponent[],
  anchor: { index: number; group: string } | null,
): Section[] {
  const items = rows.map((row, index) => {
    const source = anchor?.index === index ? anchor.group : row.group;
    return {
      row,
      index,
      key: groupSectionKey(source),
      label: normalizeGroupName(source),
    };
  });
  items.sort((a, b) =>
    compareComponentsByGroup(
      { name: a.row.name, group: a.label },
      { name: b.row.name, group: b.label },
    ),
  );

  const sections: Section[] = [];
  for (const item of items) {
    const last = sections[sections.length - 1];
    if (!last || last.key !== item.key) {
      sections.push({
        key: item.key,
        label: item.label || "Ungrouped",
        items: [],
      });
    }
    sections[sections.length - 1].items.push({ row: item.row, index: item.index });
  }
  return sections;
}

export default function ComponentsPage() {
  const { data, loading, error, reload } = usePortfolio();
  const [rows, setRows] = useState<DraftComponent[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [groupAnchor, setGroupAnchor] = useState<{
    index: number;
    group: string;
  } | null>(null);

  useEffect(() => {
    if (data) setRows(data.components.map((c) => toDraft(c)));
  }, [data]);

  const sum = useMemo(() => sumTargetPercents(rows), [rows]);
  const nameError = useMemo(() => validateComponentNames(rows), [rows]);
  const conflict = useMemo(() => nameError ?? targetConflict(rows), [nameError, rows]);
  const splitGroups = useMemo(() => tickersInSeveralGroups(rows), [rows]);
  const valid = !nameError && targetsSumTo100(rows);
  const sections = useMemo(
    () => sectionsFor(rows, groupAnchor),
    [rows, groupAnchor],
  );
  const groupTotals = useMemo(
    () =>
      buildGroupAllocation(
        dedupeByTicker(rows).map((row) => ({
          group: row.group,
          valueEur: 0,
          currentPercent: 0,
          targetPercent: row.targetPercent,
        })),
      ),
    [rows],
  );
  const knownGroups = useMemo(() => {
    const names = new Set<string>();
    for (const row of rows) {
      const name = normalizeGroupName(row.group);
      if (name) names.add(name);
    }
    return [...names].sort(compareNames);
  }, [rows]);
  const quoteByName = useMemo(
    () => new Map((data?.prices ?? []).map((quote) => [quote.component, quote])),
    [data?.prices],
  );
  const baseCurrency = data?.settings.baseCurrency ?? "EUR";

  const update = (index: number, patch: Partial<Component>) => {
    setRows((prev) => {
      const current = { ...prev[index], ...patch };
      if (patch.ticker !== undefined && patch.ticker.trim()) {
        const key = rowIdentity(current).key;
        const sibling = prev.find(
          (row, rowIndex) => rowIndex !== index && rowIdentity(row).key === key,
        );
        if (sibling) current.targetPercent = sibling.targetPercent;
      }
      const next = prev.map((row, rowIndex) => (rowIndex === index ? current : row));
      if (patch.targetPercent !== undefined && current.ticker.trim()) {
        const key = rowIdentity(current).key;
        return next.map((row) =>
          rowIdentity(row).key === key
            ? { ...row, targetPercent: current.targetPercent }
            : row,
        );
      }
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      if (!valid) {
        throw new Error(conflict ?? "Targets must sum to 100% before saving.");
      }
      const res = await fetch("/api/components", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ components: withoutIds(rows) }),
      });
      const json = (await res.json()) as {
        error?: string;
        orphanedTransactions?: string[];
      };
      if (!res.ok) throw new Error(json.error ?? "Save failed");
      if (json.orphanedTransactions && json.orphanedTransactions.length > 0) {
        setMessage(
          `Components saved. Warning: transactions exist for renamed/removed component(s): ${json.orphanedTransactions.join(", ")}.`,
        );
      } else {
        setMessage("Components saved.");
      }
      await reload();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) return <p className="text-[var(--muted)]">Loading…</p>;
  if (error && !data) return <p className="text-[var(--danger)]">{error}</p>;

  return (
    <div className="space-y-6">
      <section>
        <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
          Universe
        </p>
        <h1 className="font-display text-2xl tracking-tight sm:text-3xl">Components</h1>
        <p className="mt-1 max-w-2xl text-sm text-[var(--muted)]">
          Give components the same group to see that sleeve&apos;s combined
          weight on the dashboard. Components that share a ticker also share one
          target, and those targets must sum to 100%.
        </p>
      </section>

      <div className="rounded-md bg-[var(--accent-soft)] px-3 py-2 text-sm text-[var(--accent)]">
        Example starting set: Equities 85% (S&amp;P 500, World, EM, TVBETETF)
        and Crypto 15% (Bitcoin).
      </div>

      {groupTotals.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {groupTotals.map((group) => (
            <li
              key={group.group}
              className="rounded-md bg-[var(--background-accent)] px-2.5 py-1 text-sm"
            >
              <span className="font-medium">{group.group}</span>{" "}
              <span className="tabular-nums text-[var(--muted)]">
                {group.targetPercent.toFixed(2)}%
              </span>
            </li>
          ))}
        </ul>
      )}

      <datalist id="component-groups">
        {knownGroups.map((group) => (
          <option key={group} value={group} />
        ))}
      </datalist>

      <div className="space-y-5 lg:hidden">
        {sections.map((section) => (
          <section key={section.key || "ungrouped"} className="space-y-3">
            <h2 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--muted)]">
              {section.label}
            </h2>
            <ul className="space-y-3">
              {section.items.map(({ row, index }) => (
                <li key={row.id} className="surface space-y-3 rounded p-3">
                  <label className="block text-sm">
                    Name
                    <input
                      className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
                      value={row.name}
                      onChange={(e) => update(index, { name: e.target.value })}
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="text-sm">
                      Group
                      <GroupInput
                        className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
                        value={row.group}
                        onChange={(group) => update(index, { group })}
                        onFocus={() =>
                          setGroupAnchor({ index, group: row.group })
                        }
                        onBlur={() =>
                          setGroupAnchor((current) =>
                            current?.index === index ? null : current,
                          )
                        }
                      />
                    </label>
                    <label className="text-sm">
                      Type
                      <select
                        className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
                        value={row.type}
                        onChange={(e) =>
                          update(index, { type: e.target.value as ComponentType })
                        }
                      >
                        {TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-sm">
                      Ticker
                      <input
                        className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
                        value={row.ticker}
                        onChange={(e) => update(index, { ticker: e.target.value })}
                      />
                    </label>
                    <div className="text-sm">
                      Price
                      <div className="mt-1 px-1 py-2">
                        <CurrentPrice
                          quote={quoteByName.get(row.name)}
                          baseCurrency={baseCurrency}
                          fxRates={data?.fxRates}
                        />
                      </div>
                    </div>
                    <label className="text-sm">
                      Currency
                      <CurrencySelect
                        className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
                        value={row.currency}
                        onChange={(currency) => update(index, { currency })}
                      />
                    </label>
                    <label className="text-sm">
                      Broker
                      <input
                        className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
                        value={row.broker}
                        onChange={(e) => update(index, { broker: e.target.value })}
                      />
                    </label>
                    <label className="text-sm">
                      Target %
                      <input
                        type="number"
                        className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
                        value={row.targetPercent}
                        onChange={(e) =>
                          update(index, { targetPercent: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label className="flex items-center gap-2 self-end pb-2 text-sm">
                      <input
                        type="checkbox"
                        className="h-4 w-4"
                        checked={row.fractional}
                        onChange={(e) =>
                          update(index, { fractional: e.target.checked })
                        }
                      />
                      Fractional
                    </label>
                  </div>
                  <button
                    type="button"
                    className="text-sm text-[var(--danger)]"
                    onClick={() =>
                      setRows((prev) => prev.filter((_, i) => i !== index))
                    }
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="surface hidden overflow-x-auto rounded lg:block">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] text-[var(--muted)]">
            <tr>
              <th className="px-2 py-3 font-medium">Name</th>
              <th className="px-2 py-3 font-medium">Group</th>
              <th className="px-2 py-3 font-medium">Type</th>
              <th className="px-2 py-3 font-medium">Ticker</th>
              <th className="px-2 py-3 font-medium">Price</th>
              <th className="px-2 py-3 font-medium">CCY</th>
              <th className="px-2 py-3 font-medium">Broker</th>
              <th className="px-2 py-3 font-medium">Target %</th>
              <th className="px-2 py-3 font-medium">Frac</th>
              <th className="px-2 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {sections.map((section) => (
              <SectionRows
                key={section.key || "ungrouped"}
                section={section}
                update={update}
                onFocusGroup={(index, group) => setGroupAnchor({ index, group })}
                onBlurGroup={(index) =>
                  setGroupAnchor((current) =>
                    current?.index === index ? null : current,
                  )
                }
                onRemove={(index) =>
                  setRows((prev) => prev.filter((_, i) => i !== index))
                }
                quoteFor={(name) => quoteByName.get(name)}
                baseCurrency={baseCurrency}
                fxRates={data?.fxRates}
              />
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn-secondary rounded px-3 py-2 text-sm"
          onClick={() => setRows((prev) => [...prev, blankComponent()])}
        >
          Add component
        </button>
        <button
          type="button"
          disabled={saving || !valid}
          className="btn-primary rounded px-3 py-2 text-sm disabled:opacity-50"
          onClick={() => void save()}
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <span
          className={`text-sm ${valid ? "text-[var(--accent)]" : "text-[var(--danger)]"}`}
        >
          {conflict ?? (
            <>
              Targets sum: {sum.toFixed(2)}%
              {!valid && " — saving blocked until this is 100%"}
            </>
          )}
        </span>
      </div>

      {splitGroups.length > 0 && (
        <p className="text-sm text-[var(--muted)]">
          {splitGroups.join(", ")}{" "}
          {splitGroups.length === 1 ? "is" : "are"} in more than one group.
          The combined position is left ungrouped on the dashboard.
        </p>
      )}

      {message && <p className="text-sm text-[var(--muted)]">{message}</p>}
    </div>
  );
}

function SectionRows({
  section,
  update,
  onFocusGroup,
  onBlurGroup,
  onRemove,
  quoteFor,
  baseCurrency,
  fxRates,
}: {
  section: Section;
  update: (index: number, patch: Partial<Component>) => void;
  onFocusGroup: (index: number, group: string) => void;
  onBlurGroup: (index: number) => void;
  onRemove: (index: number) => void;
  quoteFor: (name: string) => PriceQuote | undefined;
  baseCurrency: string;
  fxRates?: CurrencyRateMap;
}) {
  return (
    <>
      <tr className="border-b border-[var(--border)]/70 bg-[var(--background-accent)]">
        <td
          colSpan={10}
          className="px-2 py-2 text-xs font-medium uppercase tracking-[0.12em] text-[var(--muted)]"
        >
          {section.label}
        </td>
      </tr>
      {section.items.map(({ row, index }) => (
        <tr key={row.id} className="border-b border-[var(--border)]/70">
          <td className="px-2 py-2">
            <input
              className="w-40 rounded border border-[var(--border)] px-2 py-1"
              value={row.name}
              onChange={(e) => update(index, { name: e.target.value })}
            />
          </td>
          <td className="px-2 py-2">
            <GroupInput
              className="w-28 rounded border border-[var(--border)] px-2 py-1"
              value={row.group}
              onChange={(group) => update(index, { group })}
              onFocus={() => onFocusGroup(index, row.group)}
              onBlur={() => onBlurGroup(index)}
            />
          </td>
          <td className="px-2 py-2">
            <select
              className="rounded border border-[var(--border)] px-2 py-1"
              value={row.type}
              onChange={(e) =>
                update(index, { type: e.target.value as ComponentType })
              }
            >
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </td>
          <td className="px-2 py-2">
            <input
              className="w-28 rounded border border-[var(--border)] px-2 py-1"
              value={row.ticker}
              onChange={(e) => update(index, { ticker: e.target.value })}
            />
          </td>
          <td className="px-2 py-2">
            <CurrentPrice
              quote={quoteFor(row.name)}
              baseCurrency={baseCurrency}
              fxRates={fxRates}
            />
          </td>
          <td className="px-2 py-2">
            <CurrencySelect
              className="rounded border border-[var(--border)] px-2 py-1"
              value={row.currency}
              onChange={(currency) => update(index, { currency })}
            />
          </td>
          <td className="px-2 py-2">
            <input
              className="w-24 rounded border border-[var(--border)] px-2 py-1"
              value={row.broker}
              onChange={(e) => update(index, { broker: e.target.value })}
            />
          </td>
          <td className="px-2 py-2">
            <input
              type="number"
              className="w-20 rounded border border-[var(--border)] px-2 py-1"
              value={row.targetPercent}
              onChange={(e) =>
                update(index, { targetPercent: Number(e.target.value) })
              }
            />
          </td>
          <td className="px-2 py-2">
            <input
              type="checkbox"
              checked={row.fractional}
              onChange={(e) => update(index, { fractional: e.target.checked })}
            />
          </td>
          <td className="px-2 py-2">
            <button
              type="button"
              className="text-xs text-[var(--danger)]"
              onClick={() => onRemove(index)}
            >
              Remove
            </button>
          </td>
        </tr>
      ))}
    </>
  );
}

function CurrentPrice({
  quote,
  baseCurrency,
  fxRates,
}: {
  quote: PriceQuote | undefined;
  baseCurrency: string;
  fxRates?: CurrencyRateMap;
}) {
  if (!quote || !(quote.lastPrice > 0)) {
    return (
      <span className="text-[var(--muted)]">
        —
        {quote && quote.status !== "ok" ? (
          <span className="block text-xs text-[var(--danger)]">{quote.status}</span>
        ) : null}
      </span>
    );
  }

  return (
    <span>
      <PricePair
        amount={quote.lastPrice}
        currency={quote.currency || baseCurrency}
        baseAmount={quote.priceEur}
        baseCurrency={baseCurrency}
        fxRates={fxRates}
      />
      {quote.status !== "ok" ? (
        <span
          className={`block text-xs ${
            quote.status === "error" ? "text-[var(--danger)]" : "text-[var(--muted)]"
          }`}
        >
          {quote.status}
        </span>
      ) : null}
    </span>
  );
}

function GroupInput({
  value,
  className,
  onChange,
  onFocus,
  onBlur,
}: {
  value: string;
  className: string;
  onChange: (value: string) => void;
  onFocus: () => void;
  onBlur: () => void;
}) {
  return (
    <input
      className={className}
      list="component-groups"
      value={value}
      placeholder="Optional"
      onChange={(e) => onChange(e.target.value)}
      onFocus={onFocus}
      onBlur={onBlur}
    />
  );
}
