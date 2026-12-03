"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    document.cookie = `app_password=${encodeURIComponent(password)}; path=/; SameSite=Lax`;
    const res = await fetch("/api/health", {
      headers: { "x-app-password": password },
    });
    if (res.status === 401) {
      setError("Wrong password");
      return;
    }
    router.replace("/");
    router.refresh();
  };

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4">
      <div className="mb-6 flex items-center gap-3">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded bg-[var(--accent)] text-base font-bold text-[var(--accent-ink)]">
          P
        </span>
        <div>
          <p className="text-lg font-semibold">Portfolio Rebalancer</p>
          <p className="text-xs text-[var(--muted)]">Deposit-only · Never sells</p>
        </div>
      </div>
      <div className="surface p-6">
        <p className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--muted)]">
          Secure access
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Unlock</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">Enter the app password.</p>
        <form onSubmit={submit} className="mt-5 space-y-3">
          <input
            type="password"
            autoFocus
            className="w-full rounded border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2.5"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button type="submit" className="btn-primary w-full rounded px-3 py-2.5">
            Continue
          </button>
        </form>
        {error && <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
      </div>
    </div>
  );
}
