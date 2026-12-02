"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatEur } from "@/src/lib/format";

export function ValueChart({
  data,
}: {
  data: Array<{ date: string; totalEur: number }>;
}) {
  return (
    <div className="surface rounded-xl p-4">
      <h3 className="mb-3 font-display text-lg">Portfolio value over time</h3>
      {data.length === 0 ? (
        <p className="py-10 text-center text-sm text-[var(--muted)]">
          No daily snapshots yet. Refresh prices to start the history.
        </p>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis
                tick={{ fontSize: 11 }}
                tickFormatter={(v) => `€${Number(v).toFixed(0)}`}
              />
              <Tooltip formatter={(v) => formatEur(Number(v))} />
              <Line
                type="monotone"
                dataKey="totalEur"
                stroke="var(--accent)"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
