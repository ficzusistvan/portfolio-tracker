"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CurrencySelect } from "@/src/components/CurrencySelect";
import type { Settings } from "@/src/domain/types";
import { usePortfolio } from "@/src/hooks/usePortfolio";
import { formatAllCurrencies } from "@/src/lib/format";
import type { StorageStatus } from "@/src/server/storage-status";

export default function SettingsPage() {
  return (
    <Suspense fallback={<p className="text-[var(--muted)]">Loading…</p>}>
      <SettingsScreen />
    </Suspense>
  );
}

function SettingsScreen() {
  const { data, loading, error, reload } = usePortfolio();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [storage, setStorage] = useState<StorageStatus | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    if (data) setSettings({ ...data.settings, bitcoinRule: { ...data.settings.bitcoinRule } });
  }, [data]);

  const searchParams = useSearchParams();
  const query = searchParams.toString();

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
  }, [query]);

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

      <StoragePanel
        status={storage}
        loadError={storageError}
        onDisconnected={() => {
          setSettings(null);
          setMessage(null);
          void reload();
        }}
      />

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
  onDisconnected,
}: {
  status: StorageStatus | null;
  loadError: string | null;
  onDisconnected: () => void;
}) {
  const sheetUrl = status?.spreadsheetId
    ? `https://docs.google.com/spreadsheets/d/${status.spreadsheetId}`
    : null;
  const router = useRouter();
  const searchParams = useSearchParams();
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const notice =
    actionNotice ??
    googleNotice(searchParams.get("google"), searchParams.get("code"));

  const disconnect = async () => {
    setDisconnecting(true);
    setActionNotice(null);
    try {
      const res = await fetch("/api/auth/google/logout", { method: "POST" });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        throw new Error(json.error ?? "Could not disconnect");
      }
      onDisconnected();
      router.replace("/settings?google=disconnected");
      router.refresh();
    } catch (e) {
      setActionNotice(e instanceof Error ? e.message : "Could not disconnect");
    } finally {
      setDisconnecting(false);
    }
  };

  return (
    <div className="surface space-y-2 rounded p-4 text-sm">
      <h2 className="font-display text-lg">Google Sheet</h2>
      {notice ? <p className="text-[var(--foreground)]">{notice}</p> : null}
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
              Google account: {status.connected ? "connected" : "not connected"}.
              Sign-in stays in this browser.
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
            <div className="flex flex-wrap gap-2 pt-1">
              <a
                href="/api/auth/google"
                className="btn-secondary inline-block rounded px-3 py-2 text-sm"
              >
                {status.connected ? "Reconnect Google account" : "Connect Google account"}
              </a>
              {status.connected ? (
                <button
                  type="button"
                  className="btn-secondary rounded px-3 py-2 text-sm"
                  disabled={disconnecting}
                  onClick={() => void disconnect()}
                >
                  {disconnecting ? "Disconnecting…" : "Disconnect"}
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function googleNotice(google: string | null, code: string | null): string | null {
  if (google === "connected") return "Google account connected.";
  if (google === "temporary") {
    return "Google connected for about an hour. In your Google Account, remove this app’s access, then connect again and accept the consent screen so the session can renew.";
  }
  if (google === "disconnected") return "Google account disconnected.";
  if (google === "error") {
    switch (code) {
      case "access_denied":
        return "Google sign-in was cancelled.";
      case "state_mismatch":
        return "Sign-in could not be verified. Try connecting again.";
      case "missing_token":
        return "Google did not return a token. Try connecting again.";
      case "missing_scopes":
        return "Google Sheets and Drive permissions are both required. Try connecting again and grant all requested permissions.";
      default:
        return "Google sign-in failed. Try connecting again.";
    }
  }
  return null;
}
