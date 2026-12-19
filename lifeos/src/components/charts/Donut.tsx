"use client";
import { useState } from "react";
import { motion } from "motion/react";

/** 24-hour (or any total) radial allocation. Segments draw in sequence; hover shows the exact value. */
export function Donut({ segments, total, center, unit = "h", size = 220 }: { segments: { label: string; value: number; color: string; dashed?: boolean }[]; total: number; center?: string; unit?: string; size?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const r = size / 2 - 14, C = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={segments.map((s) => `${s.label} ${s.value.toFixed(1)}${unit}`).join(", ")}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1A1D23" strokeWidth={16} />
        {Array.from({ length: 24 }).map((_, i) => { const a = (i / 24) * Math.PI * 2 - Math.PI / 2; return <line key={i} x1={size / 2 + Math.cos(a) * (r + 10)} y1={size / 2 + Math.sin(a) * (r + 10)} x2={size / 2 + Math.cos(a) * (r + (i % 6 ? 12 : 14))} y2={size / 2 + Math.sin(a) * (r + (i % 6 ? 12 : 14))} stroke="#3A404A" />; })}
        {segments.map((s, i) => {
          const len = (Math.max(0, s.value) / total) * C, off = acc;
          acc += len;
          return (
            <motion.circle key={s.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={hover === i ? 20 : 16} strokeOpacity={s.dashed ? 0.25 : 0.85}
              strokeDasharray={`${len} ${C - len}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} initial={{ strokeDashoffset: -off + len, opacity: 0 }} animate={{ strokeDashoffset: -off, opacity: 1 }} transition={{ duration: 0.7, delay: i * 0.06 }}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ cursor: "pointer" }} />
          );
        })}
        <text x="50%" y="47%" textAnchor="middle" className="fill-ink font-mono" fontSize={20}>{hover != null ? `${segments[hover].value.toFixed(1)}${unit}` : center ?? `${total}${unit}`}</text>
        <text x="50%" y="58%" textAnchor="middle" className="fill-ink-3 font-mono uppercase" fontSize={9} letterSpacing=".12em">{hover != null ? segments[hover].label : "average day"}</text>
      </svg>
      <ul className="text-xs space-y-1 min-w-[180px]">
        {segments.map((s, i) => (
          <li key={s.label} className={`flex items-center gap-2 ${hover === i ? "text-ink" : "text-ink-2"}`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <span className="w-2.5 h-2.5" style={{ background: s.color, opacity: s.dashed ? 0.3 : 1 }} />
            <span className="flex-1">{s.label}</span>
            <span className="font-mono num">{s.value.toFixed(1)}{unit}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
