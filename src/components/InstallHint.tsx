"use client";

import { useEffect, useState } from "react";

const DISMISS_KEY = "pwa-install-hint-dismissed";

export function InstallHint() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in navigator &&
        (navigator as Navigator & { standalone?: boolean }).standalone === true);
    if (!ios || standalone || localStorage.getItem(DISMISS_KEY) === "1") return;
    setVisible(true);
  }, []);

  if (!visible) return null;

  return (
    <div className="border-b border-[var(--border)] bg-[var(--background-accent)]">
      <div className="mx-auto flex max-w-6xl items-start gap-3 px-4 py-2.5 text-sm">
        <p className="min-w-0 flex-1 text-[var(--header-muted)]">
          Install Portfolio Rebalancer from the Share menu, then choose{" "}
          <span className="text-[var(--header-fg)]">Add to Home Screen</span>.
        </p>
        <button
          type="button"
          className="shrink-0 text-[var(--muted)] hover:text-[var(--foreground)]"
          onClick={() => {
            localStorage.setItem(DISMISS_KEY, "1");
            setVisible(false);
          }}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
