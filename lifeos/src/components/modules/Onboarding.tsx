"use client";
import { useEffect, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { ArrowRight, ArrowLeft, FlaskConical } from "lucide-react";
import { completeOnboardingAction, setModeAction } from "@/app/actions/data";
import { MODULES } from "@/lib/settings";
import { Button, Tag } from "@/components/ui";
import { cn } from "@/lib/format";
import { usePrefs } from "@/components/shell/Shell";

const CoreScene = dynamic(() => import("@/components/core/CoreScene"), { ssr: false });

const MODULE_LABELS: Record<string, string> = { health: "Health & Recovery", performance: "Physical Performance", finance: "Financial Intelligence", business: "Business Operations", productivity: "Productivity", wellbeing: "Mental Wellbeing", social: "Social Development", habits: "Habit Management", longevity: "Longevity Factors", goals: "Goal Management", benchmarks: "Benchmark Intelligence", lab: "Optimization Lab" };
const HABIT_SUGGESTIONS = ["Consistent bedtime", "Reading", "Complete planned priorities", "Time outside", "Take regular breaks", "Practice a skill", "Supervised driving practice", "Working toward nicotine cessation", "Avoid substances"];
const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "NZD", "JPY", "CHF", "SEK", "NOK", "DKK", "INR", "SGD", "ZAR", "MXN", "BRL"];
const STEPS = ["Welcome", "Identity", "Region", "Systems", "Priorities", "Targets", "Routine", "Habits", "Confirm"];

export function Onboarding({ already }: { already: boolean }) {
  const router = useRouter();
  const { graphics, reduce } = usePrefs();
  const [step, setStep] = useState(0);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [gl, setGl] = useState(false);
  const [v, setV] = useState({
    name: "", ageRange: "" as string, timeZone: "UTC", currency: "USD", modules: [...MODULES] as string[], priorities: ["", "", ""],
    monthlySavings: "", savingsGoal: "", sleepHours: "", business: "", checkinTime: "21:30", habits: [] as string[], customHabit: "",
  });
  useEffect(() => {
    try { setV((s) => ({ ...s, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" })); } catch { /* keep UTC */ }
    try { const c = document.createElement("canvas"); setGl(!!(c.getContext("webgl2") || c.getContext("webgl"))); } catch { setGl(false); }
  }, []);
  const up = (k: keyof typeof v, val: any) => setV((s) => ({ ...s, [k]: val }));
  const progress = step / (STEPS.length - 1);
  // Clusters assemble one by one as configuration progresses.
  const detail = Array.from({ length: 12 }, (_, i) => (i / 12 < progress ? 0.35 + 0.4 * progress : 0));

  const finish = () => {
    setError(null);
    start(async () => {
      const num = (s: string) => (s.trim() === "" ? null : Number(s));
      const r = await completeOnboardingAction({
        profile: { name: v.name || null, ageRange: v.ageRange || null, timeZone: v.timeZone, currency: v.currency, priorities: v.priorities.filter(Boolean) },
        modules: v.modules, checkinTime: v.checkinTime,
        targets: { monthlySavings: num(v.monthlySavings), savingsGoal: num(v.savingsGoal), sleepHours: num(v.sleepHours) },
        business: v.business.trim() || null, habits: v.habits,
      });
      if (!r.ok) { setError(r.error); return; }
      router.push("/");
      router.refresh();
    });
  };

  return (
    <div className="relative min-h-dvh overflow-hidden bg-bg">
      <div className="absolute inset-0 opacity-90">
        {gl && <CoreScene detail={detail} hasData={detail.map((d) => d > 0)} pulse={new Array(12).fill(0)} selected={null} hovered={null} isolate={false} links={[]} goals={new Array(12).fill(0)} quality={graphics} reduceMotion={reduce} resetToken={0} showLabels={step >= 3} onSelect={() => undefined} onHover={() => undefined} />}
      </div>
      <div className="absolute inset-0 bg-gradient-to-r from-bg via-bg/85 to-transparent pointer-events-none" />
      <div className="relative z-10 min-h-dvh flex items-center px-5 md:px-16 py-10">
        <div className="w-full max-w-xl">
          <div className="micro text-accent">WELCOME TO LIFE//OS</div>
          <h1 className="font-mono text-xl md:text-2xl tracking-[.12em] mt-2">INITIAL PERSONAL SYSTEM CONFIGURATION</h1>
          <div className="mt-4 flex items-center gap-3">
            <div className="flex-1 h-px bg-line relative"><motion.div className="absolute inset-y-0 left-0 bg-accent" animate={{ width: `${progress * 100}%` }} /></div>
            <span className="micro num">{String(step + 1).padStart(2, "0")}/{STEPS.length} · {STEPS[step].toUpperCase()}</span>
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3 }} className="mt-6 panel panel-ticks bg-bg-2/90 backdrop-blur p-5 space-y-4">
              {step === 0 && (
                <>
                  <p className="text-ink-2">LIFE//OS models your life as interconnected systems. Each night you record a few minutes of telemetry; everything else — analytics, diagnostics, the Life Core — is derived from what you record. Nothing leaves this computer.</p>
                  <p className="text-sm text-ink-3">Every question can be skipped and changed later in Settings.</p>
                  {already && <p className="text-sm text-warn">You've already configured LIFE//OS. Completing this again updates your profile and adds any habits you choose.</p>}
                  <form action={setModeAction}><input type="hidden" name="mode" value="demo" /><button className="flex items-center gap-2 text-sm text-ink-2 hover:text-accent"><FlaskConical size={14} /> Explore the demonstration profile first (synthetic data, stored separately)</button></form>
                </>
              )}
              {step === 1 && (
                <>
                  <Inp label="Preferred name (optional)" value={v.name} onChange={(x) => up("name", x)} />
                  <div className="space-y-1.5">
                    <span className="label block">Age range (optional)</span>
                    <p className="text-[11px] text-ink-3">Used only to select age-appropriate references (e.g. sleep recommendations) and to flag when a comparison is designed for a different age group.</p>
                    <div className="flex flex-wrap gap-1">{["13-17", "18-24", "25-34", "35-49", "50-64", "65+"].map((a) => <Chip key={a} on={v.ageRange === a} onClick={() => up("ageRange", v.ageRange === a ? "" : a)}>{a}</Chip>)}</div>
                  </div>
                </>
              )}
              {step === 2 && (
                <>
                  <Inp label="Time zone (IANA)" value={v.timeZone} onChange={(x) => up("timeZone", x)} hint="Daily records use your local calendar date in this time zone." />
                  <div className="space-y-1.5"><label className="label block" htmlFor="cur">Currency</label><select id="cur" className="input" value={v.currency} onChange={(e) => up("currency", e.target.value)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></div>
                </>
              )}
              {step === 3 && (
                <>
                  <p className="text-sm text-ink-2">Enabled systems appear in navigation. Command Center, Life Core, Diagnostics, Timeline, Check-in and Settings are always available.</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MODULES.map((m) => <Chip key={m} on={v.modules.includes(m)} onClick={() => up("modules", v.modules.includes(m) ? v.modules.filter((x) => x !== m) : [...v.modules, m])}>{MODULE_LABELS[m]}</Chip>)}
                  </div>
                </>
              )}
              {step === 4 && (
                <>
                  <p className="text-sm text-ink-2">What are your current priorities? (up to three)</p>
                  {v.priorities.map((p, i) => <Inp key={i} label={`Priority ${i + 1}`} value={p} onChange={(x) => up("priorities", v.priorities.map((q, j) => (j === i ? x : q)))} />)}
                </>
              )}
              {step === 5 && (
                <>
                  <p className="text-sm text-ink-2">Optional targets. Without a target, the related system shows "Target not configured" rather than a judgement.</p>
                  <div className="grid grid-cols-2 gap-3">
                    <Inp label={`Monthly savings (${v.currency})`} type="number" value={v.monthlySavings} onChange={(x) => up("monthlySavings", x)} />
                    <Inp label={`Savings goal (${v.currency})`} type="number" value={v.savingsGoal} onChange={(x) => up("savingsGoal", x)} />
                    <Inp label="Sleep target (hours)" type="number" value={v.sleepHours} onChange={(x) => up("sleepHours", x)} hint={v.ageRange === "13-17" ? "AASM recommends 8–10h for ages 13–18." : "AASM/SRS recommend 7h or more for adults."} />
                    <Inp label="Business or project (optional)" value={v.business} onChange={(x) => up("business", x)} />
                  </div>
                </>
              )}
              {step === 6 && <Inp label="Preferred check-in time" type="time" value={v.checkinTime} onChange={(x) => up("checkinTime", x)} hint="Shown as a reminder in the interface while LIFE//OS is open. No external notifications are sent." />}
              {step === 7 && (
                <>
                  <div className="flex flex-wrap gap-1.5">{[...HABIT_SUGGESTIONS, ...v.habits.filter((h) => !HABIT_SUGGESTIONS.includes(h))].map((h) => <Chip key={h} on={v.habits.includes(h)} onClick={() => up("habits", v.habits.includes(h) ? v.habits.filter((x) => x !== h) : [...v.habits, h])}>{h}</Chip>)}</div>
                  <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const h = v.customHabit.trim(); if (h && !v.habits.includes(h)) up("habits", [...v.habits, h]); up("customHabit", ""); }}>
                    <input className="input" placeholder="Add your own habit" value={v.customHabit} onChange={(e) => up("customHabit", e.target.value)} aria-label="Custom habit" />
                    <Button type="submit">Add</Button>
                  </form>
                  <p className="text-[11px] text-ink-3">Habits are measured kindly: missed days are information, never erased progress. Schedules and measurement types can be refined later.</p>
                </>
              )}
              {step === 8 && (
                <div className="space-y-2 text-sm">
                  <Row k="Name" v={v.name || "—"} /><Row k="Age range" v={v.ageRange || "—"} /><Row k="Time zone" v={v.timeZone} /><Row k="Currency" v={v.currency} />
                  <Row k="Systems" v={`${v.modules.length} enabled`} /><Row k="Habits" v={v.habits.join(", ") || "—"} /><Row k="Check-in" v={v.checkinTime} />
                  {error && <p className="text-alert text-xs" role="alert">{error}</p>}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
          <div className="mt-4 flex items-center gap-2">
            <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}><ArrowLeft size={13} /> Back</Button>
            <div className="flex-1" />
            {step > 0 && step < STEPS.length - 1 && <Button variant="ghost" onClick={() => setStep((s) => s + 1)}>Skip</Button>}
            {step < STEPS.length - 1 ? <Button variant="primary" onClick={() => setStep((s) => s + 1)}>Continue <ArrowRight size={13} /></Button> : <Button variant="primary" onClick={finish} disabled={pending}>{pending ? "Initializing…" : "Initialize LIFE//OS"}</Button>}
          </div>
          <div className="mt-3"><Tag>Local-only · no account · no telemetry</Tag></div>
        </div>
      </div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={cn("px-2.5 py-1.5 border text-left text-xs transition-colors", on ? "border-accent/70 text-ink bg-accent/10" : "border-line text-ink-2 hover:border-line-2")}>{children}</button>;
}
function Inp({ label, value, onChange, type = "text", hint }: { label: string; value: string; onChange: (v: string) => void; type?: string; hint?: string }) {
  const id = label.replace(/\W+/g, "-").toLowerCase();
  return <div className="space-y-1.5"><label className="label block" htmlFor={id}>{label}</label><input id={id} type={type} className={cn("input", type !== "text" && "font-mono")} value={value} onChange={(e) => onChange(e.target.value)} />{hint && <p className="text-[11px] text-ink-3">{hint}</p>}</div>;
}
function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-3 border-b border-line/60 pb-1"><span className="text-ink-3">{k}</span><span className="text-right">{v}</span></div>;
}
