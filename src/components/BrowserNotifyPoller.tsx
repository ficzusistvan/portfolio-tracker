"use client";

import { useEffect } from "react";

/**
 * Polls for server-queued browser notifications (monthly plan) and shows them
 * when permission is granted.
 */
export function BrowserNotifyPoller() {
  useEffect(() => {
    let cancelled = false;

    const tick = async () => {
      try {
        if (typeof Notification === "undefined") return;
        if (Notification.permission === "default") {
          await Notification.requestPermission();
        }
        if (Notification.permission !== "granted") return;

        const res = await fetch("/api/notifications/pending");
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
  }, []);

  return null;
}
