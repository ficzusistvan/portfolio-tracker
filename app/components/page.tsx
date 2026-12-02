"use client";

import { useEffect, useMemo, useState } from "react";
import type { Component, ComponentType } from "@/src/domain/types";
import { sumTargetPercents, targetsSumTo100 } from "@/src/domain/targets";
import { usePortfolio } from "@/src/hooks/usePortfolio";

const TYPES: ComponentType[] = ["etf", "stock", "index_fund", "crypto"];

function blankComponent(): Component {
  return {
    name: "",
    type: "etf",
    ticker: "",
    currency: "EUR",
    broker: "",
    targetPercent: 0,
    fractional: false,
  };
}

export default function ComponentsPage() {
  const { data, loading, error, reload } = usePortfolio();
  const [rows, setRows] = useState<Component[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setRows(data.components.map((c) => ({ ...c })));
  }, [data]);

  const sum = useMemo(() => sumTargetPercents(rows), [rows]);
  const valid = targetsSumTo100(rows);

  const update = (index: number, patch: Partial<Component>) => {
    setRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  };

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      if (!valid) throw new Error("Targets must sum to 100% before saving.");
      const res = await fetch("/api/components", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ components: rows }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Save failed");
      setMessage("Components saved.");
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
        <h1 className="font-display text-3xl tracking-tight">Components</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Example seed data is editable. Targets must sum to 100%.
        </p>
      </section>

      <div className="rounded-md bg-[var(--accent-soft)] px-3 py-2 text-sm text-[var(--accent)]">
        Example starting set (edit freely): S&amp;P 500 25%, MSCI World 25%, EM
        25%, TVBETETF 10%, Bitcoin 15%.
      </div>

      <div className="surface overflow-x-auto rounded">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] text-[var(--muted)]">
            <tr>
              <th className="px-2 py-3 font-medium">Name</th>
              <th className="px-2 py-3 font-medium">Type</th>
              <th className="px-2 py-3 font-medium">Ticker</th>
              <th className="px-2 py-3 font-medium">CCY</th>
              <th className="px-2 py-3 font-medium">Broker</th>
              <th className="px-2 py-3 font-medium">Target %</th>
              <th className="px-2 py-3 font-medium">Frac</th>
              <th className="px-2 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`${row.name}-${index}`} className="border-b border-[var(--border)]/70">
                <td className="px-2 py-2">
                  <input
                    className="w-40 rounded border border-[var(--border)] px-2 py-1"
                    value={row.name}
                    onChange={(e) => update(index, { name: e.target.value })}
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
                  <input
                    className="w-16 rounded border border-[var(--border)] px-2 py-1"
                    value={row.currency}
                    onChange={(e) =>
                      update(index, { currency: e.target.value.toUpperCase() })
                    }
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
                    onChange={(e) =>
                      update(index, { fractional: e.target.checked })
                    }
                  />
                </td>
                <td className="px-2 py-2">
                  <button
                    type="button"
                    className="text-xs text-[var(--danger)]"
                    onClick={() =>
                      setRows((prev) => prev.filter((_, i) => i !== index))
                    }
                  >
                    Remove
                  </button>
                </td>
              </tr>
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
          Targets sum: {sum.toFixed(2)}%
          {!valid && " — saving blocked until this is 100%"}
        </span>
      </div>

      {message && <p className="text-sm text-[var(--muted)]">{message}</p>}
    </div>
  );
}
