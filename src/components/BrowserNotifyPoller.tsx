"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Polls the server while this tab is open. That check runs the monthly plan
 * once it is due, then shows a browser notification when one is queued.
 */
export function BrowserNotifyPoller() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname === "/login") return;
    let cancelled = false;

    const tick = async () => {
      try {
        if (typeof Notification === "undefined") return;
        if (Notification.permission === "default") {
          await Notification.requestPermission();
        }
        if (Notification.permission !== "granted") return;

        const res = await fetch("/api/notifications/pending");
        if (!res.ok) return;
        const json = (await res.json()) as {
          notifications?: Array<{ id: string; title: string; body: string }>;
        };
        const list = json.notifications ?? [];
        if (list.length === 0 || cancelled) return;

        for (const n of list) {
          new Notification(n.title, { body: n.body });
        }
        await fetch("/api/notifications/pending", { method: "DELETE" });
      } catch {
        // ignore poll errors
      }
    };

    void tick();
    const id = window.setInterval(() => void tick(), 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [pathname]);

  return null;
}
