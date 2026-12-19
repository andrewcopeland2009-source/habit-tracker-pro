import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ReactNode } from 'react';

export const C = {
  accent: '#10b981',
  loss: '#e5484d',
  neutral: '#8b8b93',
  grid: 'rgba(255,255,255,0.06)',
  axis: '#6b6b73',
};

export interface Point {
  label: string;
  value: number | null;
  value2?: number | null;
  full?: string;
}

const axisProps = { stroke: C.axis, fontSize: 11, tickLine: false, axisLine: false } as const;

function Tip({ active, payload, fmt, names }: { active?: boolean; payload?: { payload: Point; value: number; dataKey: string }[]; fmt: (n: number) => string; names?: [string, string?] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-xl border border-line bg-raised px-3 py-2 text-[12px] shadow-float">
      <div className="text-faint">{p.full ?? p.label}</div>
      <div className="num font-semibold text-ink">
        {names?.[0] ? `${names[0]}: ` : ''}
        {p.value === null ? 'No entry' : fmt(p.value)}
      </div>
      {names?.[1] && (
        <div className="num font-semibold text-ink">
          {names[1]}: {p.value2 == null ? 'No entry' : fmt(p.value2)}
        </div>
      )}
    </div>
  );
}

function Frame({ height, children }: { height: number; children: ReactNode }) {
  return (
    <div style={{ height }} className="-ml-2 select-none">
      <ResponsiveContainer width="100%" height="100%">{children as React.ReactElement}</ResponsiveContainer>
    </div>
  );
}

/** Single-series bars. Negative values (losses) are red and sit below the baseline. */
export function BarSeries({ data, fmt, height = 180, color = C.accent, target, yFmt }: { data: Point[]; fmt: (n: number) => string; height?: number; color?: string; target?: number | null; yFmt?: (n: number) => string }) {
  return (
    <Frame height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={14} />
        <YAxis {...axisProps} domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]} allowDecimals={false} width={46} tickFormatter={yFmt ?? fmt} />
        <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<Tip fmt={fmt} />} />
        {target ? <ReferenceLine y={target} stroke="#a1a1aa" strokeDasharray="4 4" /> : null}
        <ReferenceLine y={0} stroke="rgba(255,255,255,0.15)" />
        <Bar dataKey="value" radius={[4, 4, 4, 4]} maxBarSize={22} isAnimationActive={false}>
          {data.map((d, i) => (
            <Cell key={i} fill={(d.value ?? 0) < 0 ? C.loss : color} />
          ))}
        </Bar>
      </BarChart>
    </Frame>
  );
}

export function LineSeries({ data, fmt, height = 180, color = C.accent, area, yFmt }: { data: Point[]; fmt: (n: number) => string; height?: number; color?: string; area?: boolean; yFmt?: (n: number) => string }) {
  if (area)
    return (
      <Frame height={height}>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="ar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.25} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={18} />
          <YAxis {...axisProps} domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]} allowDecimals={false} width={46} tickFormatter={yFmt ?? fmt} />
          <Tooltip cursor={{ stroke: 'rgba(255,255,255,0.25)' }} content={<Tip fmt={fmt} />} />
          <ReferenceLine y={0} stroke="rgba(255,255,255,0.15)" />
          <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill="url(#ar)" connectNulls isAnimationActive={false} dot={false} activeDot={{ r: 4 }} />
        </AreaChart>
      </Frame>
    );
  return (
    <Frame height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={18} />
        <YAxis {...axisProps} domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]} allowDecimals={false} width={46} tickFormatter={yFmt ?? fmt} />
        <Tooltip cursor={{ stroke: 'rgba(255,255,255,0.25)' }} content={<Tip fmt={fmt} />} />
        <Line type="monotone" dataKey="value" stroke={color} strokeWidth={2} connectNulls dot={data.length < 20 ? { r: 3, fill: color } : false} activeDot={{ r: 4 }} isAnimationActive={false} />
      </LineChart>
    </Frame>
  );
}

/** Two series side by side (income vs expenses). Gray vs emerald separates by lightness, not hue alone. */
export function PairBars({ data, fmt, names, height = 200, yFmt }: { data: Point[]; fmt: (n: number) => string; names: [string, string]; height?: number; yFmt?: (n: number) => string }) {
  return (
    <>
      <div className="mb-2 flex gap-4 px-1 text-[12px] text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: C.accent }} />{names[0]}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: C.neutral }} />{names[1]}</span>
      </div>
      <Frame height={height}>
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2} barCategoryGap="24%">
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={14} />
          <YAxis {...axisProps} domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]} allowDecimals={false} width={46} tickFormatter={yFmt ?? fmt} />
          <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<Tip fmt={fmt} names={names} />} />
          <Bar dataKey="value" fill={C.accent} radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
          <Bar dataKey="value2" fill={C.neutral} radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
        </BarChart>
      </Frame>
    </>
  );
}

/** Ranked horizontal bars as plain HTML: label, bar, value. */
export function RankBars({ rows, fmt, color = C.accent, onSelect }: { rows: { key: string; label: string; value: number; sub?: string }[]; fmt: (n: number) => string; color?: string; onSelect?: (key: string) => void }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <button key={r.key} type="button" onClick={() => onSelect?.(r.key)} className="block w-full text-left" disabled={!onSelect}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-[13px]">
            <span className="truncate text-ink">{r.label}</span>
            <span className="num shrink-0 text-muted">
              {fmt(r.value)}
              {r.sub && <span className="ml-1.5 text-faint">{r.sub}</span>}
            </span>
          </div>
          <div className="h-2 rounded-full bg-white/[0.06]">
            <div className="h-2 rounded-full" style={{ width: `${(Math.abs(r.value) / max) * 100}%`, background: r.value < 0 ? C.loss : color }} />
          </div>
        </button>
      ))}
    </div>
  );
}
