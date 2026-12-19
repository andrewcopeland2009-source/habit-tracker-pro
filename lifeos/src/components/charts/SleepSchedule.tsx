"use client";
/** Floating bars from bedtime to wake time per night on an 18:00 → 14:00 axis. Missing nights are left blank. */
import { useState } from "react";
import { motion } from "motion/react";
import { fmtDate } from "@/lib/format";
import { parseClock, formatClock } from "@/lib/time";

export function SleepSchedule({ rows, targetBed, targetWake, height = 220 }: { rows: { d: string; bed: string | null; wake: string | null }[]; targetBed?: string | null; targetWake?: string | null; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = Math.max(rows.length * 10, 300), H = height, top = 10, bottom = 22;
  const axis = (m: number) => { const x = (m - 18 * 60 + 1440) % 1440; return top + (x / (20 * 60)) * (H - top - bottom); }; // 18:00 → 14:00 (20h span)
  const ticks = [18, 21, 0, 3, 6, 9, 12].map((h) => h * 60);
  const bw = W / Math.max(rows.length, 1);
  const tb = parseClock(targetBed ?? null), tw = parseClock(targetWake ?? null);
  return (
    <div className="relative">
      <div className="overflow-x-auto scroll-thin">
        <svg width="100%" viewBox={`0 0 ${W + 40} ${H}`} preserveAspectRatio="none" style={{ height: H, minWidth: 320 }} role="img" aria-label="Sleep schedule: bedtime to wake time per night">
          {ticks.map((t) => <g key={t}><line x1={36} x2={W + 40} y1={axis(t)} y2={axis(t)} stroke="#1A1D23" /><text x={0} y={axis(t) + 3} className="recharts-text">{formatClock(t)}</text></g>)}
          {tb != null && <line x1={36} x2={W + 40} y1={axis(tb)} y2={axis(tb)} stroke="#D9FF43" strokeOpacity={0.5} strokeDasharray="4 4" />}
          {tw != null && <line x1={36} x2={W + 40} y1={axis(tw)} y2={axis(tw)} stroke="#D9FF43" strokeOpacity={0.5} strokeDasharray="4 4" />}
          {rows.map((r, i) => {
            const b = parseClock(r.bed), w = parseClock(r.wake);
            if (b == null || w == null) return null;
            const y1 = axis(b), y2 = axis(w);
            if (y2 <= y1) return null;
            return (
              <motion.rect key={r.d} x={36 + i * bw + bw * 0.2} width={Math.max(2, bw * 0.6)} y={y1} height={y2 - y1} fill={hover === i ? "#D9FF43" : "#6F9FFF"} fillOpacity={hover === i ? 0.9 : 0.55}
                initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.5, delay: i * 0.004 }} style={{ transformOrigin: `0 ${y1}px` }}
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
            );
          })}
        </svg>
      </div>
      <div className="micro mt-1 min-h-[14px]">{hover != null ? `${fmtDate(rows[hover].d, "long")} · BED ${rows[hover].bed} → WAKE ${rows[hover].wake}` : "BARS = BEDTIME → WAKE · DASHED = TARGETS · BLANK = NOT RECORDED"}</div>
    </div>
  );
}
