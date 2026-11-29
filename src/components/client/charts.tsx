"use client";
import * as React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LineChart,
  Line,
} from "recharts";

const LIGHT = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const DARK = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

function useDark() {
  const [dark, setDark] = React.useState(false);
  React.useEffect(() => {
    const el = document.documentElement;
    const upd = () => setDark(el.classList.contains("dark"));
    upd();
    const mo = new MutationObserver(upd);
    mo.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);
  return dark;
}
function useTheme() {
  const dark = useDark();
  return {
    series: dark ? DARK : LIGHT,
    grid: dark ? "#1e2d45" : "#e2e8f0",
    text: dark ? "#8ea0b8" : "#64748b",
    surface: dark ? "#0f1a2c" : "#ffffff",
    fg: dark ? "#e2e8f0" : "#0f172a",
  };
}

const fmtNum = (v: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(v);

type Series = { key: string; label: string };

function ChartTooltip({ active, payload, label, money }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; money?: boolean }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted">{p.name}:</span>
          <span className="font-medium tabular-nums">{money ? "$ " + fmtNum(p.value) : fmtNum(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

export function BarsChart({
  data,
  xKey,
  series,
  money,
  stacked,
  height = 240,
  horizontal,
}: {
  data: Record<string, string | number>[];
  xKey: string;
  series: Series[];
  money?: boolean;
  stacked?: boolean;
  height?: number;
  horizontal?: boolean;
}) {
  const t = useTheme();
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">Sin datos registrados todavía.</p>;
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
          <CartesianGrid stroke={t.grid} vertical={!!horizontal} horizontal={!horizontal} />
          {horizontal ? (
            <>
              <XAxis type="number" tick={{ fill: t.text, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={fmtNum} allowDecimals={false} />
              <YAxis type="category" dataKey={xKey} tick={{ fill: t.text, fontSize: 11 }} axisLine={false} tickLine={false} width={120} />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} tick={{ fill: t.text, fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: t.text, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={fmtNum} width={money ? 70 : 32} allowDecimals={false} />
            </>
          )}
          <Tooltip content={<ChartTooltip money={money} />} cursor={{ fill: t.grid, opacity: 0.5 }} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} formatter={(v) => <span style={{ color: t.text }}>{v}</span>} />}
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              fill={t.series[i % 8]}
              stackId={stacked ? "a" : undefined}
              radius={stacked ? 0 : horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]}
              stroke={stacked ? t.surface : undefined}
              strokeWidth={stacked ? 2 : 0}
              maxBarSize={28}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function LinesChart({ data, xKey, series, money, height = 240 }: { data: Record<string, string | number>[]; xKey: string; series: Series[]; money?: boolean; height?: number }) {
  const t = useTheme();
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">Sin datos registrados todavía.</p>;
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={t.grid} vertical={false} />
          <XAxis dataKey={xKey} tick={{ fill: t.text, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: t.text, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={fmtNum} width={money ? 70 : 32} />
          <Tooltip content={<ChartTooltip money={money} />} cursor={{ stroke: t.text, strokeDasharray: "3 3" }} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} formatter={(v) => <span style={{ color: t.text }}>{v}</span>} />}
          {series.map((s, i) => (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={t.series[i % 8]} strokeWidth={2} dot={{ r: 3, strokeWidth: 2, stroke: t.surface }} activeDot={{ r: 5, stroke: t.surface, strokeWidth: 2 }} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
