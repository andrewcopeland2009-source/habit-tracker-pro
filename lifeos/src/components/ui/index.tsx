"use client";
import { forwardRef, useEffect, useId, useRef, useState, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes } from "react";
import { animate, motion, useReducedMotion, AnimatePresence } from "motion/react";
import Link from "next/link";
import { X } from "lucide-react";
import { cn } from "@/lib/format";
import { STATUS_META, type SystemStatus } from "@/lib/systems";

/* ── Layout ──────────────────────────────────────────────────────────── */

export function PageHeader({ code, title, subtitle, actions }: { code: string; title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4 mb-5">
      <div>
        <motion.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4 }} className="micro flex items-center gap-2">
          <span className="text-accent">{code}</span>
          <span className="h-px w-8 bg-line-2" />
          <span>MODULE</span>
        </motion.div>
        <motion.h1 initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: 0.05 }} className="text-2xl md:text-[28px] font-medium tracking-tight mt-1">
          {title}
        </motion.h1>
        {subtitle && <p className="text-ink-2 text-sm mt-1 max-w-2xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({
  title, code, children, className, actions, bodyClass, ticks = true, id,
}: { title?: ReactNode; code?: string; children: ReactNode; className?: string; actions?: ReactNode; bodyClass?: string; ticks?: boolean; id?: string }) {
  return (
    <motion.section
      id={id}
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.2, 0.7, 0.2, 1] }}
      className={cn("panel hover-glow", ticks && "panel-ticks", className)}
    >
      {(title || actions) && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-[var(--pad)] py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            {code && <span className="micro text-ink-3">{code}</span>}
            <h2 className="label truncate">{title}</h2>
          </div>
          {actions}
        </div>
      )}
      <div className={cn("p-[var(--pad)]", bodyClass)}>{children}</div>
    </motion.section>
  );
}

export function Stagger({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div className={className} initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.045 } } }}>
      {children}
    </motion.div>
  );
}
export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div className={className} variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0, transition: { duration: 0.4 } } }}>
      {children}
    </motion.div>
  );
}

/* ── Numbers ─────────────────────────────────────────────────────────── */

/** Interpolates from the previous value to the new value whenever it changes. */
export function AnimatedNumber({ value, format = "num", digits = 0, currency = "USD", className }: { value: number | null | undefined; format?: "num" | "pct" | "money" | "hours"; digits?: number; currency?: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef<number | null>(null);
  const reduce = useReducedMotion();
  const fmt = (v: number) => {
    if (format === "pct") return `${(v * 100).toFixed(digits)}%`;
    if (format === "money") return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);
    if (format === "hours") { const h = Math.floor(v / 60); const m = Math.round(v % 60); return `${h}h ${String(m).padStart(2, "0")}m`; }
    return v.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
  };
  useEffect(() => {
    if (!ref.current) return;
    if (value == null || !Number.isFinite(value)) { ref.current.textContent = "—"; prev.current = null; return; }
    const from = prev.current ?? (reduce ? value : 0);
    prev.current = value;
    if (reduce || from === value) { ref.current.textContent = fmt(value); return; }
    const ctl = animate(from, value, { duration: 0.9, ease: [0.2, 0.7, 0.2, 1], onUpdate: (v) => { if (ref.current) ref.current.textContent = fmt(v); } });
    return () => ctl.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, format, digits, currency, reduce]);
  return <span ref={ref} className={cn("num font-mono", className)}>—</span>;
}

export function Metric({ label, value, sub, tone, code, href }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "pos" | "warn" | "alert" | "info"; code?: string; href?: string }) {
  const body = (
    <div className="panel panel-ticks hover-glow p-3 h-full group">
      <div className="flex items-center justify-between">
        <span className="micro">{label}</span>
        {code && <span className="micro text-ink-3/70">{code}</span>}
      </div>
      <div className={cn("mt-2 text-xl font-mono num", tone === "pos" && "text-pos", tone === "warn" && "text-warn", tone === "alert" && "text-alert", tone === "info" && "text-info")}>{value}</div>
      {sub && <div className="text-xs text-ink-2 mt-1">{sub}</div>}
    </div>
  );
  return href ? <Link href={href} className="block h-full">{body}</Link> : body;
}

/* ── Status ──────────────────────────────────────────────────────────── */

export function StatusBadge({ status }: { status: SystemStatus }) {
  const m = STATUS_META[status];
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[.12em]" style={{ color: m.color }}>
      <span aria-hidden>{m.glyph}</span>
      {m.label}
    </span>
  );
}

export function Tag({ children, tone }: { children: ReactNode; tone?: "accent" | "pos" | "warn" | "alert" | "info" | "muted" }) {
  const color = { accent: "text-accent border-accent/30", pos: "text-pos border-pos/30", warn: "text-warn border-warn/30", alert: "text-alert border-alert/30", info: "text-info border-info/30", muted: "text-ink-3 border-line" }[tone ?? "muted"];
  return <span className={cn("inline-flex items-center px-1.5 py-0.5 border font-mono text-[10px] uppercase tracking-[.12em] rounded-sm", color)}>{children}</span>;
}

/** Labels for distinguishing real data, demo data, estimates and projections. */
export function DataKind({ kind }: { kind: "recorded" | "demo" | "estimate" | "projection" | "simulation" | "reference" }) {
  const map = { recorded: ["Recorded", "pos"], demo: ["Demo data", "warn"], estimate: ["Estimate", "info"], projection: ["Projection", "info"], simulation: ["Simulation", "accent"], reference: ["Reference", "muted"] } as const;
  const [l, t] = map[kind];
  return <Tag tone={t}>{l}</Tag>;
}

/* ── Controls ────────────────────────────────────────────────────────── */

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "outline" | "danger"; size?: "sm" | "md" }>(
  function Button({ variant = "outline", size = "md", className, children, ...rest }, ref) {
    return (
      <button
        ref={ref}
        {...rest}
        className={cn(
          "inline-flex items-center justify-center gap-2 font-mono uppercase tracking-[.12em] rounded-sm transition-[background,border-color,color,transform] duration-150 active:translate-y-px active:scale-[.98] disabled:opacity-40 disabled:pointer-events-none select-none",
          size === "sm" ? "text-[10px] px-2.5 py-1.5" : "text-[11px] px-3.5 py-2",
          variant === "primary" && "bg-accent text-bg hover:bg-accent/90 font-semibold",
          variant === "outline" && "border border-line text-ink hover:border-line-2 hover:bg-bg-3",
          variant === "ghost" && "text-ink-2 hover:text-ink hover:bg-bg-3",
          variant === "danger" && "border border-alert/40 text-alert hover:bg-alert/10",
          className,
        )}
      >
        {children}
      </button>
    );
  },
);

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="label block">{label}</label>
      {children}
      {hint && !error && <p className="text-[11px] text-ink-3">{hint}</p>}
      {error && <p className="text-[11px] text-alert" role="alert">{error}</p>}
    </div>
  );
}

export function TextInput({ label, hint, error, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} htmlFor={rest.id ?? id}>
      <input id={rest.id ?? id} aria-invalid={!!error} className={cn("input", rest.type === "number" || rest.type === "time" || rest.type === "date" ? "font-mono num" : "", className)} {...rest} />
    </Field>
  );
}

export function SelectInput({ label, options, hint, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: string; options: { value: string; label: string }[] }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} htmlFor={rest.id ?? id}>
      <select id={rest.id ?? id} className="input" {...rest}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );
}

export function TextArea({ label, hint, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} htmlFor={rest.id ?? id}>
      <textarea id={rest.id ?? id} className="input min-h-[84px] resize-y" {...rest} />
    </Field>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label, size = "md" }: { value: T | null; onChange: (v: T) => void; options: { value: T; label: string }[]; label?: string; size?: "sm" | "md" }) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap border border-line rounded-sm p-0.5 gap-0.5 bg-bg">
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn("relative font-mono uppercase tracking-[.1em] rounded-[2px] transition-colors", size === "sm" ? "text-[10px] px-2 py-1" : "text-[11px] px-2.5 py-1.5", on ? "text-bg" : "text-ink-2 hover:text-ink")}
          >
            {on && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 bg-accent rounded-[2px]" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** 1–10 scale with explicit "skip" (null). Neutral colouring: no value is "bad". */
export function ScaleInput({ label, value, onChange, low = "Low", high = "High", min = 1, max = 10 }: { label: string; value: number | null | undefined; onChange: (v: number | null) => void; low?: string; high?: string; min?: number; max?: number }) {
  const vals = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <span className="label">{label}</span>
        <span className="font-mono text-sm num text-accent">{value ?? <span className="text-ink-3 text-xs">NOT RECORDED</span>}</span>
      </div>
      <div role="radiogroup" aria-label={label} className="flex gap-1">
        {vals.map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            aria-label={`${label} ${v}`}
            onClick={() => onChange(value === v ? null : v)}
            className={cn("flex-1 h-8 border font-mono text-[11px] transition-all rounded-[2px]", value === v ? "bg-accent text-bg border-accent" : value != null && v < value ? "border-accent/30 bg-accent/10 text-ink-2" : "border-line text-ink-3 hover:border-line-2 hover:text-ink")}
          >
            {v}
          </button>
        ))}
      </div>
      <div className="flex justify-between micro"><span>{low}</span><span>{high}</span></div>
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex items-center gap-3 group">
      <span className={cn("relative w-9 h-[18px] border rounded-sm transition-colors", checked ? "border-accent bg-accent/15" : "border-line bg-bg")}>
        <motion.span className={cn("absolute top-[2px] w-3 h-3 rounded-[1px]", checked ? "bg-accent" : "bg-ink-3")} animate={{ left: checked ? 19 : 2 }} transition={{ type: "spring", stiffness: 600, damping: 35 }} />
      </span>
      <span className="text-sm text-ink-2 group-hover:text-ink">{label}</span>
    </button>
  );
}

/* ── Overlays ────────────────────────────────────────────────────────── */

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-start md:items-center justify-center p-3 md:p-8 bg-black/70 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <motion.div role="dialog" aria-modal="true" aria-label={title} className={cn("panel panel-ticks w-full max-h-[90dvh] overflow-y-auto scroll-thin bg-bg-2", wide ? "max-w-4xl" : "max-w-xl")} initial={{ y: 16, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 8, opacity: 0 }} transition={{ duration: 0.25, ease: [0.2, 0.7, 0.2, 1] }}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3 sticky top-0 bg-bg-2 z-10">
              <h2 className="label">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="text-ink-3 hover:text-ink"><X size={16} /></button>
            </div>
            <div className="p-4">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmButton({ onConfirm, children, prompt = "Confirm?", variant = "danger", size = "sm" }: { onConfirm: () => void; children: ReactNode; prompt?: string; variant?: "danger" | "outline"; size?: "sm" | "md" }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  return (
    <Button type="button" variant={variant} size={size} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>
      {armed ? prompt : children}
    </Button>
  );
}

/* ── Empty states ────────────────────────────────────────────────────── */

export function EmptyState({ title = "AWAITING TELEMETRY", body, action, compact }: { title?: string; body: ReactNode; action?: ReactNode; compact?: boolean }) {
  return (
    <div className={cn("relative overflow-hidden dot-bg border border-dashed border-line flex flex-col items-center justify-center text-center gap-2", compact ? "py-6 px-4" : "py-12 px-6")}>
      <div className="scanline opacity-50" />
      <svg width="34" height="34" viewBox="0 0 34 34" className="text-ink-3" aria-hidden>
        <circle cx="17" cy="17" r="15" fill="none" stroke="currentColor" strokeDasharray="2 3" />
        <path d="M17 6v6M17 22v6M6 17h6M22 17h6" stroke="currentColor" />
        <circle cx="17" cy="17" r="2" fill="rgb(var(--accent))" />
      </svg>
      <div className="font-mono text-[11px] tracking-[.18em] text-ink-2">{title}</div>
      <div className="text-sm text-ink-3 max-w-md">{body}</div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ProgressBar({ value, color, label }: { value: number | null; color?: string; label?: string }) {
  const v = value == null ? 0 : Math.max(0, Math.min(1, value));
  return (
    <div className="w-full" aria-label={label} role="progressbar" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-[3px] bg-line relative overflow-hidden">
        <motion.div className="absolute inset-y-0 left-0" style={{ background: color ?? "rgb(var(--accent))" }} initial={{ width: 0 }} animate={{ width: `${v * 100}%` }} transition={{ duration: 0.9, ease: [0.2, 0.7, 0.2, 1] }} />
      </div>
    </div>
  );
}

export function Toast({ message, tone = "pos", onDone }: { message: string | null; tone?: "pos" | "alert" | "info"; onDone: () => void }) {
  useEffect(() => { if (!message) return; const t = setTimeout(onDone, 4200); return () => clearTimeout(t); }, [message, onDone]);
  return (
    <AnimatePresence>
      {message && (
        <motion.div role="status" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className={cn("fixed bottom-5 right-5 z-[90] panel px-4 py-3 text-sm max-w-sm border-l-2", tone === "pos" ? "border-l-pos" : tone === "alert" ? "border-l-alert" : "border-l-info")}>
          {message}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function KV({ k, v, mono = true }: { k: ReactNode; v: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5 border-b border-line/60 last:border-0">
      <span className="text-xs text-ink-2">{k}</span>
      <span className={cn("text-sm text-right", mono && "font-mono num")}>{v}</span>
    </div>
  );
}

export function Definition({ children }: { children: ReactNode }) {
  return <p className="text-[11px] leading-relaxed text-ink-3 border-l border-line pl-2">{children}</p>;
}
