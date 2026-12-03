"use client";

import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { AllocationRow } from "@/src/domain/types";

const COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
];

const tooltipStyle = {
  backgroundColor: "#1e2329",
  border: "1px solid #2b3139",
  borderRadius: 8,
  color: "#eaecef",
};

function Donut({
  title,
  data,
  valueKey,
}: {
  title: string;
  data: Array<{ name: string; value: number }>;
  valueKey: string;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex flex-1 flex-col items-center gap-2">
      <h3 className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--muted)]">
        {title}
      </h3>
      <div className="h-48 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={50}
              outerRadius={74}
              paddingAngle={2}
              stroke="var(--card)"
            >
              {data.map((_, i) => (
                <Cell key={`${valueKey}-${i}`} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value) =>
                typeof value === "number"
                  ? `${value.toFixed(1)}%`
                  : String(value)
              }
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      {data.length === 0 || total <= 0 ? (
        <p className="text-xs text-[var(--muted)]">No holdings yet</p>
      ) : (
        <ul className="grid w-full gap-1 text-sm">
          {data.map((slice, i) => (
            <li key={`${valueKey}-${slice.name}`} className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden
                  className="h-2.5 w-2.5 shrink-0 rounded-sm"
                  style={{ background: COLORS[i % COLORS.length] }}
                />
                <span className="truncate">{slice.name}</span>
              </span>
              <span className="shrink-0 tabular-nums text-[var(--muted)]">
                {slice.value.toFixed(1)}%
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function sliceName(row: AllocationRow): string {
  return row.lots.length > 1 && row.ticker.trim() ? row.ticker : row.component;
}

export function AllocationCharts({ rows }: { rows: AllocationRow[] }) {
  const current = rows.map((r) => ({
    name: sliceName(r),
    value: Math.max(0, r.currentPercent),
  }));
  const target = rows.map((r) => ({
    name: sliceName(r),
    value: Math.max(0, r.targetPercent),
  }));

  return (
    <div className="surface grid gap-4 p-4 sm:grid-cols-2">
      <Donut title="Current allocation" data={current} valueKey="current" />
      <Donut title="Target allocation" data={target} valueKey="target" />
    </div>
  );
}
