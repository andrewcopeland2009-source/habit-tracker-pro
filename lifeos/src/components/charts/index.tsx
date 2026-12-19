"use client";
/**
 * Chart kit. Conventions: gaps (null) are never bridged — lines break where data is missing; value axes for
 * quantities start at zero unless a domain is given explicitly; every chart has units and an sr-only summary.
 */
import { useMemo, useState, type ReactNode } from "react";
import {
  ResponsiveContainer, LineChart, Line, AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine,
  ScatterChart, Scatter, ZAxis, ComposedChart, Cell, Legend,
} from "recharts";
import { motion } from "motion/react";
import { fmtDate, fmtHours } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { formatClock } from "@/lib/time";
import { addDays, eachDay, weekday } from "@/lib/dates";

/**
 * Formatters may be functions (client callers) or a serializable spec (server components cannot pass functions).
 * Spec: value × scale, then `map` lookup by the original value, else formatted by `t` with optional suffix.
 */
export interface FmtSpec { t?: "num" | "money" | "hours" | "pct" | "clock"; d?: number; cur?: string; compact?: boolean; scale?: number; suf?: string; map?: Record<string, string> }
export type Fmt = ((v: number) => string) | FmtSpec;
export function toFmt(f: Fmt | undefined, fallback: (v: number) => string = (v) => `${Number.isInteger(v) ? v : v.toFixed(1)}`): (v: number) => string {
  if (!f) return fallback;
  if (typeof f === "function") return f;
  return (raw: number) => {
    if (f.map && f.map[String(raw)] != null) return f.map[String(raw)];
    const v = raw * (f.scale ?? 1);
    let out: string;
    switch (f.t) {
      case "money": out = formatMoney(Math.round(v), f.cur ?? "USD", { compact: f.compact }); break;
      case "hours": out = fmtHours(v); break;
      case "pct": out = `${(v * 100).toFixed(f.d ?? 0)}%`; break;
      case "clock": out = formatClock(((Math.round(v) % 1440) + 1440) % 1440); break;
      default: out = f.d != null ? v.toFixed(f.d) : Number.isInteger(v) ? String(v) : v.toFixed(1);
    }
    return out + (f.suf ?? "");
  };
}

const AX = { stroke: "#22262D", tickLine: false, axisLine: { stroke: "#22262D" } } as const;
export const PALETTE = ["#D9FF43", "#6F9FFF", "#47D993", "#E8B85A", "#B89CFF", "#E08FB4", "#6FD6C6", "#9299A3"];

function TipBox({ title, rows }: { title: ReactNode; rows: { label: string; value: ReactNode; color?: string }[] }) {
  return (
    <div className="panel px-3 py-2 min-w-[150px] shadow-2xl">
      <div className="micro mb-1">{title}</div>
      {rows.map((r, i) => (
        <div key={i} className="flex items-center justify-between gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-ink-2">{r.color && <span className="w-2 h-[2px]" style={{ background: r.color }} />}{r.label}</span>
          <span className="font-mono num">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

function makeTip(fmt: (v: number) => string, labelFmt?: (l: string) => string) {
  return function Tip({ active, payload, label }: any) {
    if (!active || !payload?.length) return null;
    return (
      <TipBox
        title={labelFmt ? labelFmt(label) : typeof label === "string" && /^\d{4}-\d{2}-\d{2}$/.test(label) ? fmtDate(label, "long") : label}
        rows={payload.filter((p: any) => p.value != null).map((p: any) => ({ label: p.name, value: fmt(Number(p.value)), color: p.color || p.stroke || p.fill }))}
      />
    );
  };
}

const cursor = { stroke: "rgb(var(--accent))", strokeWidth: 1, strokeDasharray: "3 3" };

export interface Series { key: string; label: string; color?: string; type?: "line" | "area" | "bar"; dashed?: boolean; yAxis?: "left" | "right"; stack?: string }

export function TimeChart({
  data, series, unit = "", height = 220, target, targetLabel, yDomain, fmt, xKey = "d", summary, rightUnit,
}: {
  data: Record<string, any>[]; series: Series[]; unit?: string; height?: number; target?: number | null; targetLabel?: string;
  yDomain?: [number | "auto" | "dataMin" | "dataMax", number | "auto" | "dataMin" | "dataMax"]; fmt?: Fmt; xKey?: string; summary?: string; rightUnit?: string;
}) {
  const f = toFmt(fmt, (v: number) => `${Number.isInteger(v) ? v : v.toFixed(1)}${unit}`);
  const hasRight = series.some((s) => s.yAxis === "right");
  return (
    <figure className="w-full" style={{ height }}>
      {summary && <figcaption className="sr-only">{summary}</figcaption>}
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 8, right: hasRight ? 0 : 8, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey={xKey} {...AX} tickFormatter={(d) => (typeof d === "string" && d.length === 10 ? fmtDate(d) : d)} minTickGap={28} />
          <YAxis yAxisId="left" {...AX} domain={yDomain ?? [0, "auto"]} tickFormatter={(v) => f(v)} width={56} />
          {hasRight && <YAxis yAxisId="right" orientation="right" {...AX} tickFormatter={(v) => `${v}${rightUnit ?? ""}`} width={44} />}
          <Tooltip content={makeTip(f)} cursor={cursor} />
          {target != null && <ReferenceLine yAxisId="left" y={target} stroke="#D9FF43" strokeOpacity={0.5} strokeDasharray="4 4" label={{ value: targetLabel ?? "TARGET", position: "insideTopRight", fill: "#9299A3", fontSize: 9 }} />}
          {series.map((s, i) => {
            const color = s.color ?? PALETTE[i % PALETTE.length];
            const common = { dataKey: s.key, name: s.label, yAxisId: s.yAxis ?? "left", isAnimationActive: true, animationDuration: 700 } as const;
            if (s.type === "bar") return <Bar key={s.key} {...common} fill={color} fillOpacity={0.75} stackId={s.stack} maxBarSize={18} />;
            if (s.type === "area") return <Area key={s.key} {...common} type="monotone" stroke={color} fill={color} fillOpacity={0.08} strokeWidth={1.5} connectNulls={false} dot={false} stackId={s.stack} />;
            return <Line key={s.key} {...common} type="monotone" stroke={color} strokeWidth={s.dashed ? 1 : 1.6} strokeDasharray={s.dashed ? "4 3" : undefined} dot={false} activeDot={{ r: 3, fill: color, stroke: "#08090B" }} connectNulls={false} />;
          })}
          {series.length > 1 && <Legend iconType="plainline" wrapperStyle={{ fontSize: 10, fontFamily: "JetBrains Mono Variable", textTransform: "uppercase", letterSpacing: ".1em", color: "#9299A3" }} />}
        </ComposedChart>
      </ResponsiveContainer>
    </figure>
  );
}

export function StackedBars({ data, series, unit = "", height = 220, xKey = "d", fmt, summary }: { data: Record<string, any>[]; series: Series[]; unit?: string; height?: number; xKey?: string; fmt?: Fmt; summary?: string }) {
  const f = toFmt(fmt, (v: number) => `${Number.isInteger(v) ? v : v.toFixed(1)}${unit}`);
  return (
    <figure style={{ height }} className="w-full">
      {summary && <figcaption className="sr-only">{summary}</figcaption>}
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey={xKey} {...AX} tickFormatter={(d) => (typeof d === "string" && d.length === 10 ? fmtDate(d) : d)} minTickGap={20} />
          <YAxis {...AX} tickFormatter={(v) => f(v)} width={56} />
          <Tooltip content={makeTip(f)} cursor={{ fill: "rgba(255,255,255,.03)" }} />
          {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} stackId="a" fill={s.color ?? PALETTE[i % PALETTE.length]} fillOpacity={0.8} maxBarSize={28} animationDuration={700} />)}
          <Legend iconType="square" wrapperStyle={{ fontSize: 10, fontFamily: "JetBrains Mono Variable", textTransform: "uppercase", letterSpacing: ".1em", color: "#9299A3" }} />
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

export function ScatterPlot({ points, xLabel, yLabel, xUnit = "", yUnit = "", height = 240, trend }: { points: { x: number; y: number; date?: string }[]; xLabel: string; yLabel: string; xUnit?: string; yUnit?: string; height?: number; trend?: { slope: number; intercept: number } | null }) {
  const xs = points.map((p) => p.x);
  const lo = Math.min(...xs), hi = Math.max(...xs);
  const line = trend && points.length > 1 ? [{ x: lo, y: trend.intercept + trend.slope * lo }, { x: hi, y: trend.intercept + trend.slope * hi }] : null;
  return (
    <figure style={{ height }} className="w-full">
      <figcaption className="sr-only">Scatterplot of {yLabel} against {xLabel}, {points.length} days.</figcaption>
      <ResponsiveContainer>
        <ScatterChart margin={{ top: 8, right: 12, bottom: 16, left: -8 }}>
          <CartesianGrid />
          <XAxis type="number" dataKey="x" name={xLabel} {...AX} domain={["auto", "auto"]} label={{ value: `${xLabel}${xUnit ? ` (${xUnit})` : ""}`, position: "insideBottom", offset: -8, fill: "#59616D", fontSize: 10 }} />
          <YAxis type="number" dataKey="y" name={yLabel} {...AX} domain={["auto", "auto"]} width={48} />
          <ZAxis range={[28, 28]} />
          <Tooltip cursor={cursor} content={({ active, payload }: any) => active && payload?.length ? (
            <TipBox title={payload[0].payload.date ? fmtDate(payload[0].payload.date, "long") : "Observation"} rows={[{ label: xLabel, value: `${Number(payload[0].payload.x).toFixed(1)}${xUnit}` }, { label: yLabel, value: `${Number(payload[0].payload.y).toFixed(1)}${yUnit}` }]} />
          ) : null} />
          <Scatter data={points} fill="#6F9FFF" fillOpacity={0.6} animationDuration={600} />
          {line && <Scatter data={line} line={{ stroke: "rgb(217 255 67)", strokeDasharray: "4 4" }} shape={() => null as any} legendType="none" isAnimationActive={false} />}
        </ScatterChart>
      </ResponsiveContainer>
    </figure>
  );
}

export function HBarList({ items, fmt: fmtIn, color = "#6F9FFF", max }: { items: { label: string; value: number; sub?: string; color?: string }[]; fmt: Fmt; color?: string; max?: number }) {
  const fmt = toFmt(fmtIn);
  const m = max ?? Math.max(1, ...items.map((i) => Math.abs(i.value)));
  return (
    <ul className="space-y-2">
      {items.map((it, i) => (
        <li key={it.label} className="group">
          <div className="flex justify-between text-xs mb-1">
            <span className="text-ink-2 capitalize">{it.label.replace(/_/g, " ")}{it.sub && <span className="text-ink-3 ml-2">{it.sub}</span>}</span>
            <span className="font-mono num">{fmt(it.value)}</span>
          </div>
          <div className="h-[5px] bg-line/60">
            <motion.div className="h-full" style={{ background: it.color ?? color }} initial={{ width: 0 }} animate={{ width: `${(Math.abs(it.value) / m) * 100}%` }} transition={{ duration: 0.7, delay: i * 0.04 }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** GitHub-style calendar heatmap. Unrecorded days are drawn as outlines, not as zero. */
export function CalendarHeatmap({ values, start, end, color = "#D9FF43", fmt: fmtIn, label, min, max }: { values: Record<string, number | null>; start: string; end: string; color?: string; fmt: Fmt; label: string; min?: number; max?: number }) {
  const fmt = toFmt(fmtIn);
  const [hover, setHover] = useState<{ d: string; v: number | null } | null>(null);
  const days = useMemo(() => {
    const s = addDays(start, -((weekday(start) + 6) % 7));
    return eachDay(s, end);
  }, [start, end]);
  const nums = Object.values(values).filter((v): v is number => v != null);
  const lo = min ?? Math.min(...nums, 0), hi = max ?? Math.max(...nums, 1);
  const cell = 11, gap = 2;
  const cols = Math.ceil(days.length / 7);
  return (
    <div>
      <div className="overflow-x-auto scroll-thin">
        <svg width={cols * (cell + gap) + 20} height={7 * (cell + gap) + 4} role="img" aria-label={`${label} calendar heatmap from ${start} to ${end}`}>
          {["M", "", "W", "", "F", "", "S"].map((l, i) => <text key={i} x={0} y={i * (cell + gap) + cell - 1} className="recharts-text" fontSize={8}>{l}</text>)}
          {days.map((d, i) => {
            const v = values[d];
            const out = d < start || d > end;
            const t = v == null ? 0 : (v - lo) / (hi - lo || 1);
            return (
              <rect
                key={d}
                x={14 + Math.floor(i / 7) * (cell + gap)}
                y={(i % 7) * (cell + gap)}
                width={cell}
                height={cell}
                rx={1}
                fill={v == null ? "transparent" : color}
                fillOpacity={v == null ? 0 : 0.12 + t * 0.88}
                stroke={out ? "transparent" : v == null ? "#22262D" : "none"}
                onMouseEnter={() => setHover({ d, v: v ?? null })}
                onMouseLeave={() => setHover(null)}
              />
            );
          })}
        </svg>
      </div>
      <div className="flex justify-between items-center mt-2 min-h-[18px]">
        <span className="micro">{hover ? `${fmtDate(hover.d, "long")} · ${hover.v == null ? "NOT RECORDED" : fmt(hover.v)}` : `${label.toUpperCase()} · OUTLINE = NOT RECORDED`}</span>
        <span className="flex items-center gap-1 micro">LOW{[0.15, 0.4, 0.7, 1].map((o) => <span key={o} className="w-2.5 h-2.5" style={{ background: color, opacity: o }} />)}HIGH</span>
      </div>
    </div>
  );
}

export function Histogram({ bins, unit = "", color = "#6F9FFF", height = 180, fmtX }: { bins: { x0: number; x1: number; count: number }[]; unit?: string; color?: string; height?: number; fmtX?: Fmt }) {
  const fx = toFmt(fmtX, (v: number) => `${v.toFixed(1)}${unit}`);
  const data = bins.map((b) => ({ label: `${fx(b.x0)}–${fx(b.x1)}`, count: b.count }));
  return (
    <figure style={{ height }} className="w-full">
      <figcaption className="sr-only">Distribution histogram with {bins.length} bins.</figcaption>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }} barCategoryGap={1}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" {...AX} interval="preserveStartEnd" minTickGap={10} />
          <YAxis {...AX} allowDecimals={false} width={40} />
          <Tooltip content={makeTip((v) => `${v} days`, (l) => l)} cursor={{ fill: "rgba(255,255,255,.03)" }} />
          <Bar dataKey="count" name="Days" fill={color} fillOpacity={0.7} animationDuration={600} />
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

/** Waterfall: running total built from signed steps; last bar is the resulting total. */
export function Waterfall({ steps, fmt: fmtIn, height = 240, totalLabel = "Result" }: { steps: { label: string; value: number }[]; fmt: Fmt; height?: number; totalLabel?: string }) {
  const fmt = toFmt(fmtIn);
  let run = 0;
  const data = steps.map((s) => {
    const start = run;
    run += s.value;
    return { label: s.label, base: Math.min(start, run), size: Math.abs(s.value), raw: s.value };
  });
  data.push({ label: totalLabel, base: Math.min(0, run), size: Math.abs(run), raw: run });
  return (
    <figure style={{ height }} className="w-full">
      <figcaption className="sr-only">Waterfall reconciliation ending at {fmt(run)}.</figcaption>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" {...AX} interval={0} tick={{ fontSize: 9 }} />
          <YAxis {...AX} tickFormatter={(v) => fmt(v)} width={64} />
          <ReferenceLine y={0} stroke="#59616D" />
          <Tooltip cursor={{ fill: "rgba(255,255,255,.03)" }} content={({ active, payload }: any) => active && payload?.length ? <TipBox title={payload[0].payload.label} rows={[{ label: "Amount", value: fmt(payload[0].payload.raw) }]} /> : null} />
          <Bar dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} />
          <Bar dataKey="size" stackId="w" animationDuration={700}>
            {data.map((d, i) => <Cell key={i} fill={i === data.length - 1 ? "#D9FF43" : d.raw >= 0 ? "#47D993" : "#E06C75"} fillOpacity={0.8} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

/** Bullet chart for target comparisons. */
export function Bullet({ label, value, target, max, fmt: fmtIn, ranges }: { label: string; value: number | null; target?: number | null; max: number; fmt: Fmt; ranges?: [number, number] | null }) {
  const fmt = toFmt(fmtIn);
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / (max || 1)) * 100))}%`;
  return (
    <div>
      <div className="flex justify-between text-xs mb-1.5">
        <span className="text-ink-2">{label}</span>
        <span className="font-mono num">{value == null ? "—" : fmt(value)}{target != null && <span className="text-ink-3"> / {fmt(target)}</span>}</span>
      </div>
      <div className="relative h-3 bg-bg border border-line">
        {ranges && <div className="absolute inset-y-0 bg-info/15 border-x border-info/40" style={{ left: pct(ranges[0]), width: `calc(${pct(ranges[1])} - ${pct(ranges[0])})` }} />}
        {value != null && <motion.div className="absolute top-[3px] bottom-[3px] left-0 bg-ink/80" initial={{ width: 0 }} animate={{ width: pct(value) }} transition={{ duration: 0.8 }} />}
        {target != null && <div className="absolute -top-1 -bottom-1 w-[2px] bg-accent" style={{ left: pct(target) }} title="Target" />}
      </div>
    </div>
  );
}

export function Sparkline({ values, color = "#D9FF43", width = 96, height = 26 }: { values: (number | null)[]; color?: string; width?: number; height?: number }) {
  const v = values.filter((x): x is number => x != null);
  if (v.length < 2) return <svg width={width} height={height} aria-hidden><line x1={0} x2={width} y1={height / 2} y2={height / 2} stroke="#22262D" strokeDasharray="2 3" /></svg>;
  const lo = Math.min(...v), hi = Math.max(...v);
  const segs: string[] = [];
  let cur = "";
  values.forEach((x, i) => {
    if (x == null) { if (cur) segs.push(cur); cur = ""; return; }
    const px = (i / (values.length - 1)) * width;
    const py = height - 2 - ((x - lo) / (hi - lo || 1)) * (height - 4);
    cur += `${cur ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`;
  });
  if (cur) segs.push(cur);
  return (
    <svg width={width} height={height} aria-hidden>
      {segs.map((d, i) => <motion.path key={i} d={d} fill="none" stroke={color} strokeWidth={1.3} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9 }} />)}
    </svg>
  );
}

/** Population distribution curve from percentile points with an optional personal marker. */
export function DistributionCurve({ points, marker, unit = "", height = 160 }: { points: { p: number; value: number }[]; marker?: number | null; unit?: string; height?: number }) {
  const data = points.map((p) => ({ value: p.value, p: p.p }));
  return (
    <figure style={{ height }} className="w-full">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <XAxis dataKey="value" type="number" domain={["dataMin", "dataMax"]} {...AX} tickFormatter={(v) => `${v}${unit}`} />
          <YAxis dataKey="p" {...AX} domain={[0, 100]} tickFormatter={(v) => `P${v}`} width={44} />
          <Area dataKey="p" type="monotone" stroke="#6F9FFF" fill="#6F9FFF" fillOpacity={0.1} />
          {marker != null && <ReferenceLine x={marker} stroke="#D9FF43" label={{ value: "YOU", fill: "#D9FF43", fontSize: 9, position: "top" }} />}
        </AreaChart>
      </ResponsiveContainer>
    </figure>
  );
}

export { LineChart, Line, ResponsiveContainer };
