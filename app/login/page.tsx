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
    // Set cookie for middleware; HttpOnly would need an API — fine for home LAN use
    document.cookie = `app_password=${encodeURIComponent(password)}; path=/; SameSite=Lax`;
    const res = await fetch("/api/health", {
      headers: { "x-app-password": password },
    });
    if (!res.ok) {
      setError("Wrong password");
      return;
    }
    router.replace("/");
    router.refresh();
  };

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-sm flex-col justify-center gap-4 px-4">
      <h1 className="font-display text-3xl text-[var(--accent)]">
        Portfolio Rebalancer
      </h1>
      <p className="text-sm text-[var(--muted)]">Enter the app password.</p>
      <form onSubmit={submit} className="space-y-3">
        <input
          type="password"
          autoFocus
          className="w-full rounded-md border border-[var(--border)] px-3 py-2"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button
          type="submit"
          className="w-full rounded-md bg-[var(--accent)] px-3 py-2 text-white"
        >
          Unlock
        </button>
      </form>
      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
    </div>
  );
}
