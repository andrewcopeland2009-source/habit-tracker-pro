"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import { Crosshair, Expand, Focus, Pause, Play, RotateCcw, SkipBack, SkipForward, Tags, Undo2, ArrowUpRight } from "lucide-react";
import type { CoreData, CoreDaily } from "@/analytics/core";
import { SYSTEMS, STATUS_META, systemAnchor, type SystemKey, type SystemStatus } from "@/lib/systems";
import { addDays, diffDays } from "@/lib/dates";
import { cn, fmtDate, fmtHours, fmtNum, fmtPct } from "@/lib/format";
import { usePrefs } from "@/components/shell/Shell";
import { Segmented, Tag } from "@/components/ui";

const CoreScene = dynamic(() => import("./CoreScene"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 flex items-center justify-center micro">INITIALIZING VISUALIZATION…</div>,
});

const WINDOWS = [{ value: "30", label: "30D" }, { value: "90", label: "90D" }, { value: "365", label: "1Y" }, { value: "all", label: "ALL" }] as const;
type Win = (typeof WINDOWS)[number]["value"];

const TREND: Partial<Record<SystemKey, { key: keyof CoreDaily; label: string; fmt: (v: number) => string; agg?: "sum" }>> = {
  health: { key: "sleepH", label: "Avg sleep", fmt: (v) => fmtHours(v * 60) },
  recovery: { key: "energy", label: "Morning energy", fmt: (v) => `${fmtNum(v)}/10` },
  fitness: { key: "active", label: "Active days", fmt: (v) => fmtNum(v, 0), agg: "sum" },
  productivity: { key: "focus", label: "Avg focus", fmt: (v) => fmtHours(v) },
  learning: { key: "learnH", label: "Learning", fmt: (v) => `${fmtNum(v)}h`, agg: "sum" },
  business: { key: "bizH", label: "Business hours", fmt: (v) => `${fmtNum(v)}h`, agg: "sum" },
  mind: { key: "mood", label: "Avg mood", fmt: (v) => `${fmtNum(v)}/10` },
  social: { key: "socialMin", label: "Social time", fmt: (v) => fmtHours(v), agg: "sum" },
  habits: { key: "habitRate", label: "Habit completion", fmt: (v) => fmtPct(v) },
};

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return false;
  }
}

function countUpTo(dates: string[], start: string, end: string) {
  // dates sorted ascending
  let lo = 0, hi = dates.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (dates[m] < start) lo = m + 1; else hi = m; }
  let lo2 = lo, hi2 = dates.length;
  while (lo2 < hi2) { const m = (lo2 + hi2) >> 1; if (dates[m] <= end) lo2 = m + 1; else hi2 = m; }
  return lo2 - lo;
}

export function CoreView({ data, variant = "full", pulseSystems = [] }: { data: CoreData; variant?: "full" | "embedded"; pulseSystems?: string[] }) {
  const { graphics, reduce } = usePrefs();
  const [gl, setGl] = useState<boolean | null>(null);
  const [selected, setSelected] = useState<SystemKey | null>(null);
  const [hovered, setHovered] = useState<SystemKey | null>(null);
  const [isolate, setIsolate] = useState(false);
  const [labels, setLabels] = useState(true);
  const [win, setWin] = useState<Win>("90");
  const [reset, setReset] = useState(0);
  const [date, setDate] = useState(data.today);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<"1" | "4" | "12">("4");
  const [pulse, setPulse] = useState<number[]>(() => SYSTEMS.map((s) => (pulseSystems.includes(s.key) ? 1 : 0)));
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => setGl(hasWebGL()), []);
  const first = data.firstDate ?? data.today;
  const totalDays = Math.max(0, diffDays(data.today, first));
  const isPresent = date === data.today;

  // Pulse decay
  useEffect(() => {
    if (pulse.every((p) => p <= 0.001)) return;
    const t = setInterval(() => setPulse((ps) => ps.map((p) => (p > 0.01 ? p * 0.86 : 0))), 60);
    return () => clearInterval(t);
  }, [pulse]);
  useEffect(() => { if (pulseSystems.length) setPulse(SYSTEMS.map((s) => (pulseSystems.includes(s.key) ? 1 : 0))); }, [pulseSystems]);

  // Playback
  useEffect(() => {
    if (!playing) return;
    const stepMs = { "1": 700, "4": 180, "12": 60 }[speed];
    const t = setInterval(() => {
      setDate((d) => {
        if (d >= data.today) { setPlaying(false); return d; }
        const n = addDays(d, 1);
        // pulse systems that recorded something on the new day
        setPulse(SYSTEMS.map((s, i) => (data.systems[i].recordDates.includes(n) ? 0.9 : 0)));
        return n;
      });
    }, stepMs);
    return () => clearInterval(t);
  }, [playing, speed, data.today, data.systems]);

  const windowDays = win === "all" ? Math.max(30, diffDays(date, first) + 1) : Number(win);
  const wStart = win === "all" ? first : addDays(date, -(Number(win) - 1));
  const counts = data.systems.map((s) => countUpTo(s.recordDates, wStart, date));
  const detail = counts.map((n) => (n === 0 ? 0 : 0.18 + 0.82 * Math.min(1, Math.log1p(n) / Math.log1p(windowDays))));
  const hasData = counts.map((n) => n > 0);

  const links = useMemo(() => {
    const idx = (k: string) => SYSTEMS.findIndex((s) => s.key === k);
    return data.links.map((l) => ({ a: idx(l.a), b: idx(l.b), kind: l.kind })).filter((l) => l.a >= 0 && l.b >= 0);
  }, [data.links]);

  const fullscreen = () => {
    const el = box.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen?.().catch(() => undefined);
  };

  const onSelect = useCallback((k: SystemKey | null) => setSelected(k), []);
  const sel = selected ? data.systems.find((s) => s.key === selected)! : null;
  const selIdx = selected ? SYSTEMS.findIndex((s) => s.key === selected) : -1;

  const trend = useMemo(() => {
    if (!selected || !TREND[selected]) return null;
    const t = TREND[selected]!;
    const pick = (a: string, b: string) => data.daily.filter((d) => d.d >= a && d.d <= b).map((d) => d[t.key] as number | null).filter((v): v is number => v != null);
    const cur = pick(addDays(date, -6), date), prev = pick(addDays(date, -13), addDays(date, -7));
    const agg = (xs: number[]) => (xs.length ? (t.agg === "sum" ? xs.reduce((a, b) => a + b, 0) : xs.reduce((a, b) => a + b, 0) / xs.length) : null);
    return { label: t.label, cur: agg(cur), prev: agg(prev), n: cur.length, fmt: t.fmt };
  }, [selected, date, data.daily]);

  const related = selIdx >= 0 ? data.links.filter((l) => l.a === selected || l.b === selected) : [];
  const height = variant === "full" ? "h-[calc(100dvh-210px)] min-h-[520px]" : "h-[440px] md:h-[520px]";

  return (
    <div ref={box} className={cn("relative panel overflow-hidden bg-bg", height)}>
      {/* Canvas or fallback */}
      <div className="absolute inset-0">
        {gl === false ? (
          <Fallback2D data={data} detail={detail} selected={selected} onSelect={onSelect} />
        ) : gl ? (
          <CoreScene
            detail={detail} hasData={hasData} pulse={pulse} selected={selected} hovered={hovered} isolate={isolate} links={links}
            goals={data.systems.map((s) => (isPresent ? s.activeGoals : 0))} quality={graphics} reduceMotion={reduce} resetToken={reset}
            showLabels={labels} onSelect={onSelect} onHover={setHovered}
          />
        ) : null}
      </div>

      {/* HUD: corners */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute top-3 left-3 micro space-y-0.5">
          <div className="text-accent">LIFE CORE · {isPresent ? "LIVE" : "HISTORICAL PLAYBACK"}</div>
          <div>T {fmtDate(date, "long")} · WINDOW {win === "all" ? "ALL" : `${win}D`}</div>
          <div>{counts.reduce((a, b) => a + b, 0)} SYSTEM-DAYS RECORDED</div>
        </div>
        <div className="absolute bottom-3 right-3 micro text-right hidden md:block">
          <div>DRAG ROTATE · SCROLL ZOOM · RIGHT-DRAG PAN</div>
          <div>DENSITY = RECORDED INFORMATION, NOT PERFORMANCE</div>
        </div>
        {gl === false && <div className="absolute top-3 right-3 micro text-warn">WEBGL UNAVAILABLE · 2D FALLBACK</div>}
      </div>

      {/* Controls */}
      <div className="absolute top-3 right-3 flex flex-wrap justify-end gap-1.5 max-w-[60%]">
        {variant === "full" && <Segmented size="sm" label="Time window" value={win} onChange={setWin} options={WINDOWS.map((w) => ({ value: w.value, label: w.label }))} />}
        <IconBtn label="Reset camera" onClick={() => { setSelected(null); setReset((r) => r + 1); }}><RotateCcw size={13} /></IconBtn>
        <IconBtn label={isolate ? "Show all systems" : "Isolate selected system"} active={isolate} onClick={() => setIsolate((v) => !v)}><Focus size={13} /></IconBtn>
        <IconBtn label={labels ? "Hide labels" : "Show labels"} active={labels} onClick={() => setLabels((v) => !v)}><Tags size={13} /></IconBtn>
        <IconBtn label="Fullscreen" onClick={fullscreen}><Expand size={13} /></IconBtn>
      </div>

      {/* Info panel */}
      <AnimatePresence>
        {sel && (
          <motion.aside key={sel.key} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.3, ease: [0.2, 0.7, 0.2, 1] }} className="absolute top-14 right-3 bottom-20 w-[300px] max-w-[calc(100%-24px)] panel panel-ticks bg-bg-2/95 backdrop-blur-md overflow-y-auto scroll-thin" aria-live="polite">
            <div className="p-4 border-b border-line">
              <div className="micro flex justify-between"><span style={{ color: sel.color }}>{sel.code} · SYSTEM {String(selIdx + 1).padStart(2, "0")}</span><button className="pointer-events-auto hover:text-ink" onClick={() => setSelected(null)} aria-label="Close panel">×</button></div>
              <h3 className="text-lg mt-1">{sel.label}</h3>
              {isPresent ? (
                <div className="mt-1"><StatusLine status={sel.status as SystemStatus} /></div>
              ) : (
                <div className="mt-1 micro text-info">VALUES RECONSTRUCTED FROM RECORDS UP TO {date}</div>
              )}
            </div>
            <div className="p-4 space-y-3 text-sm">
              {isPresent && (
                <div className="space-y-1">
                  {sel.metrics.map((m) => <div key={m.label} className="flex justify-between"><span className="text-ink-2 text-xs">{m.label}</span><span className="font-mono num">{m.value}</span></div>)}
                </div>
              )}
              {trend && (
                <div className="border-t border-line pt-3">
                  <div className="micro mb-1">RECENT CHANGE · 7D VS PREVIOUS 7D</div>
                  <div className="flex justify-between"><span className="text-ink-2 text-xs">{trend.label}</span><span className="font-mono num">{trend.cur == null ? "—" : trend.fmt(trend.cur)}</span></div>
                  <div className="flex justify-between"><span className="text-ink-3 text-xs">Previous</span><span className="font-mono num text-ink-2">{trend.prev == null ? "—" : trend.fmt(trend.prev)}</span></div>
                  <div className="text-[11px] text-ink-3 mt-1">{trend.n} day(s) recorded in the last 7.</div>
                </div>
              )}
              <div className="border-t border-line pt-3 space-y-1">
                <div className="flex justify-between text-xs"><span className="text-ink-2">Records in window</span><span className="font-mono num">{counts[selIdx]}</span></div>
                <div className="flex justify-between text-xs"><span className="text-ink-2">Last updated</span><span className="font-mono num">{sel.recordDates.filter((d) => d <= date).at(-1) ?? "—"}</span></div>
                {!hasData[selIdx] && <p className="text-[11px] text-ink-3">No information recorded in this window — the cluster is shown neutral and less defined.</p>}
              </div>
              {isPresent && sel.goalNames.length > 0 && (
                <div className="border-t border-line pt-3">
                  <div className="micro mb-1">ACTIVE GOALS</div>
                  <ul className="space-y-1">{sel.goalNames.slice(0, 5).map((g) => <li key={g} className="text-xs flex gap-2"><span className="text-accent">◇</span>{g}</li>)}</ul>
                </div>
              )}
              {related.length > 0 && (
                <div className="border-t border-line pt-3">
                  <div className="micro mb-1">CONNECTIONS</div>
                  <ul className="space-y-1">
                    {related.map((l, i) => {
                      const other = l.a === selected ? l.b : l.a;
                      return (
                        <li key={i} className="text-xs flex items-center justify-between gap-2">
                          <button className="text-ink-2 hover:text-ink text-left" onClick={() => setSelected(other)}>{SYSTEMS.find((s) => s.key === other)?.label}</button>
                          {l.kind === "correlation" ? <Tag tone="info">ρ {l.r?.toFixed(2)}</Tag> : <span className="micro">STRUCTURAL</span>}
                        </li>
                      );
                    })}
                  </ul>
                  {related.some((l) => l.kind === "correlation") && <p className="text-[10px] text-ink-3 mt-1">Correlation links are exploratory associations (≥ the minimum paired observations), not causes.</p>}
                </div>
              )}
              <p className="text-[11px] text-ink-3 border-l border-line pl-2">{sel.basis}</p>
              <Link href={sel.route} className="flex items-center justify-between border border-line px-3 py-2 font-mono text-[10px] tracking-[.14em] uppercase hover:border-accent/60 hover:text-accent">
                Open analytics module <ArrowUpRight size={13} />
              </Link>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Playback timeline */}
      {variant === "full" && (
        <div className="absolute left-3 right-3 bottom-3 panel bg-bg-2/90 backdrop-blur-md px-3 py-2 flex items-center gap-3">
          <IconBtn label="Previous day" onClick={() => setDate((d) => (d > first ? addDays(d, -1) : d))}><SkipBack size={13} /></IconBtn>
          <IconBtn label={playing ? "Pause" : "Play"} active={playing} onClick={() => { if (!playing && date >= data.today) setDate(first); setPlaying((p) => !p); }}>{playing ? <Pause size={13} /> : <Play size={13} />}</IconBtn>
          <IconBtn label="Next day" onClick={() => setDate((d) => (d < data.today ? addDays(d, 1) : d))}><SkipForward size={13} /></IconBtn>
          <input
            type="range" className="slider flex-1" min={0} max={totalDays} value={diffDays(date, first)} aria-label="Scrub timeline" aria-valuetext={date}
            onChange={(e) => { setPlaying(false); setDate(addDays(first, Number(e.target.value))); }} disabled={totalDays === 0}
          />
          <span className="font-mono text-[11px] num w-[86px] text-right">{date}</span>
          <Segmented size="sm" label="Playback speed" value={speed} onChange={setSpeed} options={[{ value: "1", label: "1×" }, { value: "4", label: "4×" }, { value: "12", label: "12×" }]} />
          <IconBtn label="Return to present" active={isPresent} onClick={() => { setPlaying(false); setDate(data.today); }}><Undo2 size={13} /></IconBtn>
        </div>
      )}

      {/* Accessible system list (equivalent to clicking clusters) */}
      <div className="absolute left-3 top-20 flex flex-col gap-0.5 max-h-[60%] overflow-y-auto scroll-thin bg-bg/60 backdrop-blur-sm p-1">
        {data.systems.map((s, i) => (
          <button
            key={s.key}
            onClick={() => setSelected(selected === s.key ? null : s.key)}
            onMouseEnter={() => setHovered(s.key)}
            onMouseLeave={() => setHovered(null)}
            aria-pressed={selected === s.key}
            className={cn("flex items-center gap-2 px-1.5 py-[3px] text-left font-mono text-[10px] tracking-[.12em] uppercase transition-colors", selected === s.key ? "text-ink bg-bg-3/80" : "text-ink-3 hover:text-ink")}
          >
            <span className="w-1.5 h-1.5" style={{ background: hasData[i] ? s.color : "#59616D" }} />
            <span className="hidden sm:inline">{s.label}</span><span className="sm:hidden">{s.code}</span>
            {isPresent && <span style={{ color: STATUS_META[s.status as SystemStatus].color }} aria-label={STATUS_META[s.status as SystemStatus].label}>{STATUS_META[s.status as SystemStatus].glyph}</span>}
          </button>
        ))}
      </div>
      {selected == null && !hovered && <div className="absolute inset-0 pointer-events-none flex items-center justify-center"><Crosshair size={18} className="text-ink-3/30" /></div>}
    </div>
  );
}

function StatusLine({ status }: { status: SystemStatus }) {
  const m = STATUS_META[status];
  return <span className="font-mono text-[10.5px] tracking-[.12em] uppercase" style={{ color: m.color }}>{m.glyph} {m.label}</span>;
}

function IconBtn({ children, label, onClick, active }: { children: React.ReactNode; label: string; onClick: () => void; active?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={cn("w-7 h-7 flex items-center justify-center border bg-bg/80 backdrop-blur transition-colors active:translate-y-px", active ? "border-accent/60 text-accent" : "border-line text-ink-2 hover:text-ink hover:border-line-2")}>
      {children}
    </button>
  );
}

/** 2D top-down projection used when WebGL is unavailable. Same data, same interactions. */
function Fallback2D({ data, detail, selected, onSelect }: { data: CoreData; detail: number[]; selected: SystemKey | null; onSelect: (k: SystemKey | null) => void }) {
  const P = (i: number) => { const [x, , z] = systemAnchor(i); return [300 + x * 34, 240 + z * 26] as const; };
  return (
    <svg viewBox="0 0 600 480" className="w-full h-full" role="img" aria-label="Life Core 2D network">
      {data.links.map((l, i) => {
        const a = SYSTEMS.findIndex((s) => s.key === l.a), b = SYSTEMS.findIndex((s) => s.key === l.b);
        const [x1, y1] = P(a), [x2, y2] = P(b);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={l.kind === "correlation" ? "#6F9FFF" : "#22262D"} strokeWidth={l.kind === "correlation" ? 1.2 : 0.8} />;
      })}
      <circle cx={300} cy={240} r={26} fill="none" stroke="#D9FF43" strokeOpacity={0.4} />
      {SYSTEMS.map((s, i) => {
        const [x, y] = P(i);
        return (
          <g key={s.key} onClick={() => onSelect(selected === s.key ? null : s.key)} className="cursor-pointer">
            <line x1={300} y1={240} x2={x} y2={y} stroke={s.color} strokeOpacity={0.15} />
            <circle cx={x} cy={y} r={8 + detail[i] * 22} fill={detail[i] > 0 ? s.color : "#59616D"} fillOpacity={0.12 + detail[i] * 0.3} stroke={selected === s.key ? "#fff" : s.color} strokeOpacity={0.6} />
            <text x={x} y={y - 14 - detail[i] * 22} textAnchor="middle" className="recharts-text" fill={s.color}>{s.code}</text>
          </g>
        );
      })}
    </svg>
  );
}
