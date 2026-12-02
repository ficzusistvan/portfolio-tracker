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

const tick = { fontSize: 11, fill: "#848e9c" };
const tooltipStyle = {
  backgroundColor: "#1e2329",
  border: "1px solid #2b3139",
  borderRadius: 8,
  color: "#eaecef",
};

export function ValueChart({
  data,
}: {
  data: Array<{ date: string; totalEur: number }>;
}) {
  return (
    <div className="surface p-4">
      <p className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--muted)]">
        History
      </p>
      <h3 className="mb-3 text-lg font-semibold tracking-tight">
        Portfolio value over time
      </h3>
      {data.length === 0 ? (
        <p className="py-10 text-center text-sm text-[var(--muted)]">
          No daily snapshots yet. Refresh prices to start the history.
        </p>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={tick} minTickGap={28} />
              <YAxis
                width={52}
                tick={tick}
                tickFormatter={(v) => `€${Number(v).toFixed(0)}`}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(v) => formatEur(Number(v))}
              />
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
