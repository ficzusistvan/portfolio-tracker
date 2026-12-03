"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CurrencySelect } from "@/src/components/CurrencySelect";
import { PricePair } from "@/src/components/PricePair";
import { isCurrency } from "@/src/domain/currencies";
import { compareNameThenDate } from "@/src/domain/sort";
import type { Transaction } from "@/src/domain/types";
import { usePortfolio } from "@/src/hooks/usePortfolio";
import { amountInBase, formatAllCurrencies, formatUnits } from "@/src/lib/format";

export default function TransactionsPage() {
  const { data, loading, error, reload } = usePortfolio();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [form, setForm] = useState({
    date: "",
    component: "",
    units: "",
    price: "",
    currency: "EUR",
    note: "",
  });
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm((f) =>
      f.date
        ? f
        : { ...f, date: new Date().toISOString().slice(0, 10) },
    );
  }, []);

  useEffect(() => {
    if (!data) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/transactions");
        if (!res.ok) return;
        const json = (await res.json()) as { transactions?: Transaction[] };
        if (!cancelled && json.transactions) setTransactions(json.transactions);
      } catch {
        // Error state is already surfaced by usePortfolio
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [data]);

  useEffect(() => {
    if (data?.components[0] && !form.component) {
      const first = data.components[0];
      setForm((f) => ({
        ...f,
        component: first.name,
        currency: isCurrency(first.currency.toUpperCase())
          ? first.currency.toUpperCase()
          : f.currency,
      }));
    }
  }, [data, form.component]);

  const sortedTransactions = useMemo(
    () =>
      [...transactions].sort((a, b) =>
        compareNameThenDate(
          { name: a.component, date: a.date },
          { name: b.component, date: b.date },
        ),
      ),
    [transactions],
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          units: Number(form.units),
          price: form.price === "" ? 0 : Number(form.price),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Failed to add transaction");
      setMessage("Transaction appended to the sheet.");
      setForm((f) => ({ ...f, units: "", price: "", note: "" }));
      await reload();
      const list = await fetch("/api/transactions").then((r) => r.json());
      setTransactions(list.transactions ?? []);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) return <p className="text-[var(--muted)]">Loading…</p>;
  if (error && !data) return <p className="text-[var(--danger)]">{error}</p>;

  const baseCurrency = data?.settings.baseCurrency ?? "EUR";
  const quoteByName = new Map((data?.prices ?? []).map((quote) => [quote.component, quote]));
  const pricePair = (tx: Transaction) =>
    tx.price > 0 ? (
      <PricePair
        amount={tx.price}
        currency={tx.currency}
        baseAmount={amountInBase(tx.price, tx.currency, baseCurrency, quoteByName.get(tx.component))}
        baseCurrency={baseCurrency}
        fxRates={data?.fxRates}
      />
    ) : (
      <span className="text-[var(--muted)]">—</span>
    );

  return (
    <div className="space-y-6">
      <section>
        <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
          Ledger
        </p>
        <h1 className="font-display text-2xl tracking-tight sm:text-3xl">Transactions</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Holdings are the sum of these rows. Rebalance never writes purchases
          here automatically.
        </p>
      </section>

      <form onSubmit={submit} className="surface grid gap-3 rounded p-4 sm:grid-cols-2">
        <label className="text-sm">
          Date
          <input
            type="date"
            required
            className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
          />
        </label>
        <label className="text-sm">
          Component
          <select
            required
            className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
            value={form.component}
            onChange={(e) => {
              const name = e.target.value;
              const selected = data?.components.find((c) => c.name === name);
              const currency = selected?.currency.toUpperCase();
              setForm({
                ...form,
                component: name,
                currency: currency && isCurrency(currency) ? currency : form.currency,
              });
            }}
          >
            {(data?.components ?? []).map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Units
          <input
            type="number"
            step="any"
            required
            className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
            value={form.units}
            onChange={(e) => setForm({ ...form, units: e.target.value })}
          />
        </label>
        <label className="text-sm">
          Price paid
          <span className="ml-2 text-xs font-normal text-[var(--muted)]">optional</span>
          <input
            type="number"
            step="any"
            className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
          />
          {form.price !== "" && Number(form.price) > 0 && Number.isFinite(Number(form.price)) ? (
            <span className="mt-1 block text-xs tabular-nums text-[var(--muted)]">
              {formatAllCurrencies({
                amount: Number(form.price),
                currency: form.currency,
                baseCurrency,
                baseAmount: amountInBase(
                  Number(form.price),
                  form.currency,
                  baseCurrency,
                  quoteByName.get(form.component),
                ),
                fxRates: data?.fxRates,
              })}
            </span>
          ) : null}
        </label>
        <label className="text-sm">
          Currency
          <CurrencySelect
            className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
            value={form.currency}
            onChange={(currency) => setForm({ ...form, currency })}
          />
        </label>
        <label className="text-sm sm:col-span-2">
          Note
          <input
            className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
            value={form.note}
            onChange={(e) => setForm({ ...form, note: e.target.value })}
          />
        </label>
        <button
          type="submit"
          disabled={saving}
          className="btn-primary rounded px-3 py-2 text-sm sm:col-span-2"
        >
          {saving ? "Saving…" : "Add transaction"}
        </button>
      </form>

      {message && <p className="text-sm text-[var(--muted)]">{message}</p>}

      <ul className="space-y-2 md:hidden">
        {sortedTransactions.length === 0 ? (
          <li className="surface rounded px-3 py-6 text-center text-sm text-[var(--muted)]">
            No transactions yet.
          </li>
        ) : (
          sortedTransactions.map((tx, i) => (
            <li
              key={`card-${tx.date}-${tx.component}-${i}`}
              className="surface rounded p-3"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 font-medium">{tx.component}</p>
                <p className="shrink-0 text-xs text-[var(--muted)]">{tx.date}</p>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-[var(--muted)]">Units</dt>
                  <dd className="tabular-nums">{formatUnits(tx.units)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--muted)]">Price</dt>
                  <dd>{pricePair(tx)}</dd>
                </div>
              </dl>
              {tx.note ? (
                <p className="mt-2 text-sm text-[var(--muted)]">{tx.note}</p>
              ) : null}
            </li>
          ))
        )}
      </ul>

      <div className="surface hidden overflow-x-auto rounded md:block">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] text-[var(--muted)]">
            <tr>
              <th className="px-3 py-3 font-medium">Date</th>
              <th className="px-3 py-3 font-medium">Component</th>
              <th className="px-3 py-3 font-medium">Units</th>
              <th className="px-3 py-3 font-medium">Price</th>
              <th className="px-3 py-3 font-medium">Note</th>
            </tr>
          </thead>
          <tbody>
            {sortedTransactions.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-[var(--muted)]">
                  No transactions yet.
                </td>
              </tr>
            ) : (
              sortedTransactions.map((tx, i) => (
                <tr key={`${tx.date}-${tx.component}-${i}`} className="border-b border-[var(--border)]/70">
                  <td className="px-3 py-2">{tx.date}</td>
                  <td className="px-3 py-2">{tx.component}</td>
                  <td className="px-3 py-2 tabular-nums">{formatUnits(tx.units)}</td>
                  <td className="px-3 py-2">{pricePair(tx)}</td>
                  <td className="px-3 py-2">{tx.note}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
