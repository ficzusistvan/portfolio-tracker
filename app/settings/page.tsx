"use client";

import { useEffect, useState } from "react";
import { CurrencySelect } from "@/src/components/CurrencySelect";
import type { Settings } from "@/src/domain/types";
import { usePortfolio } from "@/src/hooks/usePortfolio";
import { formatAllCurrencies } from "@/src/lib/format";
import type { StorageStatus } from "@/src/server/storage-status";

export default function SettingsPage() {
  const { data, loading, error, reload } = usePortfolio();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [storage, setStorage] = useState<StorageStatus | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    if (data) setSettings({ ...data.settings, bitcoinRule: { ...data.settings.bitcoinRule } });
  }, [data]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/storage/status");
        const json = (await res.json()) as StorageStatus & { error?: string };
        if (!res.ok) throw new Error(json.error ?? "Could not read storage status");
        if (!cancelled) setStorage(json);
      } catch (e) {
        if (!cancelled) {
          setStorageError(e instanceof Error ? e.message : "Could not read storage status");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    if (!settings) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      const json = (await res.json()) as {
        error?: string;
        baseCurrencyChanged?: boolean;
      };
      if (!res.ok) throw new Error(json.error ?? "Save failed");
      setMessage(
        json.baseCurrencyChanged
          ? "Settings saved. Base currency changed — refresh prices on the Dashboard before rebalancing."
          : "Settings saved.",
      );
      await reload();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section>
        <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
          Preferences
        </p>
        <h1 className="font-display text-2xl tracking-tight sm:text-3xl">Settings</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Defaults for deposits, scheduling, min order size, and the Bitcoin boost rule.
        </p>
      </section>

      {loading && !settings ? <p className="text-[var(--muted)]">Loading…</p> : null}
      {error && !settings ? <p className="text-[var(--danger)]">{error}</p> : null}

      {settings ? (
      <>
      <div className="surface grid gap-4 rounded p-4 sm:grid-cols-2">
        <label className="text-sm">
          Base currency
          <CurrencySelect
            className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
            value={settings.baseCurrency}
            onChange={(baseCurrency) => setSettings({ ...settings, baseCurrency })}
          />
        </label>
        <label className="text-sm">
          Default monthly deposit ({settings.baseCurrency})
          <input
            type="number"
            min={0}
            className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
            value={settings.defaultDeposit}
            onChange={(e) =>
              setSettings({ ...settings, defaultDeposit: Number(e.target.value) })
            }
          />
          {data?.fxRates && settings.baseCurrency === data.settings.baseCurrency && Number.isFinite(settings.defaultDeposit) ? (
            <span className="mt-1 block text-xs tabular-nums text-[var(--muted)]">
              {formatAllCurrencies({
                amount: settings.defaultDeposit,
                currency: settings.baseCurrency,
                baseCurrency: settings.baseCurrency,
                fxRates: data.fxRates,
              })}
            </span>
          ) : null}
        </label>
        <label className="text-sm">
          Schedule day of month
          <input
            type="number"
            min={1}
            max={28}
            className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
            value={settings.scheduleDay}
            onChange={(e) =>
              setSettings({ ...settings, scheduleDay: Number(e.target.value) })
            }
          />
        </label>
        <label className="text-sm">
          Schedule time (HH:MM)
          <input
            className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
            value={settings.scheduleTime}
            onChange={(e) =>
              setSettings({ ...settings, scheduleTime: e.target.value })
            }
          />
        </label>
        <label className="text-sm">
          Minimum order size ({settings.baseCurrency})
          <input
            type="number"
            min={0}
            className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
            value={settings.minOrderEur}
            onChange={(e) =>
              setSettings({ ...settings, minOrderEur: Number(e.target.value) })
            }
          />
          {data?.fxRates && settings.baseCurrency === data.settings.baseCurrency && Number.isFinite(settings.minOrderEur) ? (
            <span className="mt-1 block text-xs tabular-nums text-[var(--muted)]">
              {formatAllCurrencies({
                amount: settings.minOrderEur,
                currency: settings.baseCurrency,
                baseCurrency: settings.baseCurrency,
                fxRates: data.fxRates,
              })}
            </span>
          ) : null}
        </label>
        <label className="text-sm">
          Notification channel
          <select
            className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
            value={settings.notifyChannel}
            onChange={(e) =>
              setSettings({
                ...settings,
                notifyChannel: e.target.value as Settings["notifyChannel"],
              })
            }
          >
            <option value="none">none</option>
            <option value="browser">browser</option>
          </select>
        </label>
      </div>

      <div className="surface space-y-3 rounded p-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={settings.bitcoinRule.enabled}
            onChange={(e) =>
              setSettings({
                ...settings,
                bitcoinRule: {
                  ...settings.bitcoinRule,
                  enabled: e.target.checked,
                },
              })
            }
          />
          Enable Bitcoin boost rule
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ["threshold1", "Threshold 1 (e.g. 0.15)"],
              ["multiplier1", "Multiplier 1"],
              ["threshold2", "Threshold 2 (e.g. 0.30)"],
              ["multiplier2", "Multiplier 2"],
              ["cap", "Cap"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="text-sm">
              {label}
              <input
                type="number"
                step="any"
                className="mt-1 w-full rounded border border-[var(--border)] px-3 py-2"
                value={settings.bitcoinRule[key]}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    bitcoinRule: {
                      ...settings.bitcoinRule,
                      [key]: Number(e.target.value),
                    },
                  })
                }
              />
            </label>
          ))}
        </div>
      </div>
      </>
      ) : null}

      <StoragePanel status={storage} loadError={storageError} />

      {settings ? (
      <button
        type="button"
        disabled={saving}
        onClick={() => void save()}
        className="btn-primary rounded px-3 py-2 text-sm"
      >
        {saving ? "Saving…" : "Save settings"}
      </button>
      ) : null}
      {message && <p className="text-sm text-[var(--muted)]">{message}</p>}
    </div>
  );
}

function StoragePanel({
  status,
  loadError,
}: {
  status: StorageStatus | null;
  loadError: string | null;
}) {
  const sheetUrl = status?.spreadsheetId
    ? `https://docs.google.com/spreadsheets/d/${status.spreadsheetId}`
    : null;

  return (
    <div className="surface space-y-2 rounded p-4 text-sm">
      <h2 className="font-display text-lg">Google Sheet</h2>
      {!status && !loadError ? (
        <p className="text-[var(--muted)]">Checking storage…</p>
      ) : null}
      {loadError ? <p className="text-[var(--danger)]">{loadError}</p> : null}
      {status ? (
        <>
          <p className="text-[var(--muted)]">
            Storage mode: <code>{status.storageMode}</code>
          </p>
          {status.storageMode === "memory" ? (
            <p className="text-[var(--muted)]">
              Data stays in server memory for this process. It is not written to a Google Sheet.
            </p>
          ) : (
            <p className="text-[var(--muted)]">
              Google account: {status.connected ? "connected" : "not connected"}
            </p>
          )}
          {status.storageMode === "google" && status.spreadsheetName ? (
            <p className="text-[var(--muted)]">
              Sheet:{" "}
              {sheetUrl ? (
                <a href={sheetUrl} className="underline" target="_blank" rel="noreferrer">
                  {status.spreadsheetName}
                </a>
              ) : (
                status.spreadsheetName
              )}
            </p>
          ) : null}
          {status.error ? <p className="text-[var(--danger)]">{status.error}</p> : null}
          {status.storageMode === "google" ? (
            <a
              href="/api/auth/google"
              className="btn-secondary inline-block rounded px-3 py-2 text-sm"
            >
              {status.connected ? "Reconnect Google account" : "Connect Google account"}
            </a>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
