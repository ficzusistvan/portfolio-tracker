"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/rebalance", label: "Rebalance" },
  { href: "/components", label: "Components" },
  { href: "/transactions", label: "Transactions" },
  { href: "/settings", label: "Settings" },
  { href: "/guide", label: "Guide" },
];

export function AppNav() {
  const pathname = usePathname();
  if (pathname === "/login") return null;

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--header-bg)]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:justify-between md:gap-4">
        <div className="flex shrink-0 items-center gap-3">
          <span
            aria-hidden
            className="inline-flex h-7 w-7 items-center justify-center rounded bg-[var(--accent)] text-sm font-bold text-[var(--accent-ink)]"
          >
            P
          </span>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold tracking-tight text-[var(--header-fg)]">
              Portfolio Rebalancer
            </p>
            <p className="text-[11px] text-[var(--header-muted)]">
              Deposit-only · Never sells
            </p>
          </div>
        </div>
        <nav className="grid grid-cols-3 gap-1 md:flex md:flex-wrap md:justify-end">
          {LINKS.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded px-2 py-2 text-center text-sm font-medium leading-tight transition-colors md:px-3 md:text-left ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--header-muted)] hover:text-[var(--header-fg)]"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
