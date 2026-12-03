"use client";

import { useEffect, useState } from "react";

const THRESHOLD = 70;

function runningStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    ("standalone" in navigator &&
      (navigator as Navigator & { standalone?: boolean }).standalone === true)
  );
}

export function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!runningStandalone()) return;

    let startY = 0;
    let tracking = false;
    let distance = 0;

    const reset = () => {
      tracking = false;
      distance = 0;
      setPull(0);
      setArmed(false);
    };

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1 || window.scrollY > 0) return;
      startY = event.touches[0].clientY;
      tracking = true;
      distance = 0;
    };

    const onMove = (event: TouchEvent) => {
      if (!tracking) return;
      if (window.scrollY > 0) {
        reset();
        return;
      }
      const dy = event.touches[0].clientY - startY;
      if (dy <= 0) {
        distance = 0;
        setPull(0);
        setArmed(false);
        return;
      }
      distance = Math.min(dy * 0.45, 110);
      setPull(distance);
      setArmed(distance >= THRESHOLD);
      event.preventDefault();
    };

    const onEnd = () => {
      if (!tracking) return;
      if (distance >= THRESHOLD) {
        tracking = false;
        setPull(THRESHOLD);
        setArmed(true);
        window.location.reload();
        return;
      }
      reset();
    };

    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd);
    document.addEventListener("touchcancel", reset);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", reset);
    };
  }, []);

  if (pull <= 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-50 flex justify-center"
      style={{ top: "calc(env(safe-area-inset-top) + 0.5rem)" }}
    >
      <p className="rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-xs text-[var(--foreground)]">
        {armed ? "Release to refresh" : "Pull to refresh"}
      </p>
    </div>
  );
}
