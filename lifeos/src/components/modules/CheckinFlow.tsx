"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { ArrowLeft, ArrowRight, Check, CircleDashed, History, Save, Trash2 } from "lucide-react";
import { saveCheckinAction, saveDraftAction, discardDraftAction, deleteCheckinAction } from "@/app/actions/checkin";
import { Button, ScaleInput, Segmented, Tag, ConfirmButton } from "@/components/ui";
import { sleepDuration } from "@/lib/time";
import { cn, fmtDate, fmtHours } from "@/lib/format";

type Obj = Record<string, any>;
export interface CheckinInitial {
  date: string; today: string; exists: boolean; currency: string;
  sleep: Obj; activity: Obj; productivity: Obj; finance: Obj; wellbeing: Obj; reflection: Obj;
  habits: { habitId: number; status: string | null; value: number | null; cravings: number | null; trigger: string | null; note: string | null }[];
  metrics: Record<string, number>;
  draft: { payload: string; updatedAt: string } | null;
  habitDefs: { id: number; name: string; measurement: string; unit: string | null; target: number | null; cessation: boolean; options: string[] }[];
  metricDefs: { key: string; name: string; unit: string | null; min: number | null; max: number | null; precision: number; inputType: string; description: string | null }[];
  businesses: { id: number; name: string }[];
  recentDates: string[];
}
interface FormState { sleep: Obj; activity: Obj; productivity: Obj; finance: Obj; wellbeing: Obj; habits: CheckinInitial["habits"]; reflection: Obj; metrics: Record<string, number | null> }

const STEPS = [
  { key: "sleep", code: "01", title: "Sleep and recovery" },
  { key: "physical", code: "02", title: "Physical wellbeing" },
  { key: "work", code: "03", title: "Work and productivity" },
  { key: "finance", code: "04", title: "Financial activity" },
  { key: "mind", code: "05", title: "Mental and social wellbeing" },
  { key: "habits", code: "06", title: "Habits" },
  { key: "reflection", code: "07", title: "Reflection" },
] as const;

const clean = (o: Obj) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export function CheckinFlow({ initial }: { initial: CheckinInitial }) {
  const router = useRouter();
  const base: FormState = useMemo(() => ({
    sleep: clean(initial.sleep), activity: clean(initial.activity), productivity: { ...clean(initial.productivity), distractions: (initial.productivity.distractions ?? []).join(", ") },
    finance: clean(initial.finance), wellbeing: { ...clean(initial.wellbeing), stressors: (initial.wellbeing.stressors ?? []).join(", "), copingStrategies: (initial.wellbeing.copingStrategies ?? []).join(", ") },
    habits: initial.habits, reflection: clean(initial.reflection), metrics: initial.metrics,
  }), [initial]);
  const [f, setF] = useState<FormState>(base);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [dirty, setDirty] = useState(false);
  const [recover, setRecover] = useState<{ payload: FormState; at: string } | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ systems: string[]; summary: string[]; observations: { code: string; title: string; observation: string }[]; created: boolean } | null>(null);
  const [draftAt, setDraftAt] = useState<string | null>(null);
  const [, start] = useTransition();
  const lsKey = `lifeos_draft_${initial.date}`;

  // Draft recovery: local (most recent keystrokes) or server copy, whichever is newer.
  useEffect(() => {
    const local = localStorage.getItem(lsKey);
    const cands: { payload: FormState; at: string }[] = [];
    try { if (local) { const l = JSON.parse(local); cands.push({ payload: l.payload, at: l.at }); } } catch { /* ignore corrupt local draft */ }
    try { if (initial.draft) cands.push({ payload: JSON.parse(initial.draft.payload), at: initial.draft.updatedAt }); } catch { /* ignore */ }
    const best = cands.sort((a, b) => b.at.localeCompare(a.at))[0];
    if (best && JSON.stringify(best.payload) !== JSON.stringify(base)) setRecover(best);
  }, [lsKey, initial.draft, base]);

  // Autosave drafts: localStorage immediately, database debounced.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!dirty || status === "saved") return;
    const at = new Date().toISOString();
    localStorage.setItem(lsKey, JSON.stringify({ payload: f, at }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      saveDraftAction(initial.date, JSON.stringify(f)).then((r) => r.ok && setDraftAt(new Date().toLocaleTimeString()));
    }, 1500);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [f, dirty, lsKey, initial.date, status]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty && status !== "saved") e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, status]);

  const set = useCallback((section: keyof FormState, key: string, value: unknown) => {
    setDirty(true);
    setF((s) => ({ ...s, [section]: { ...(s[section] as Obj), [key]: value } }));
  }, []);
  const setHabit = (habitId: number, patch: Obj) => {
    setDirty(true);
    setF((s) => {
      const ex = s.habits.find((h) => h.habitId === habitId) ?? { habitId, status: null, value: null, cravings: null, trigger: null, note: null };
      return { ...s, habits: [...s.habits.filter((h) => h.habitId !== habitId), { ...ex, ...patch }] };
    });
  };

  const go = (n: number) => { setDir(n > step ? 1 : -1); setStep(Math.max(0, Math.min(STEPS.length - 1, n))); };
  const filled = (k: string) => {
    const o = k === "sleep" ? f.sleep : k === "physical" ? f.activity : k === "work" ? f.productivity : k === "finance" ? f.finance : k === "mind" ? f.wellbeing : k === "reflection" ? f.reflection : null;
    if (k === "habits") return f.habits.some((h) => h.status) || Object.values(f.metrics).some((v) => v != null);
    return !!o && Object.entries(o).some(([kk, v]) => kk !== "businessId" && v !== null && v !== "" && v !== undefined);
  };
  const progress = STEPS.filter((s) => filled(s.key)).length / STEPS.length;

  const submit = () => {
    setStatus("saving");
    setError(null);
    const payload = {
      date: initial.date,
      sleep: f.sleep, activity: f.activity, productivity: f.productivity, finance: f.finance, wellbeing: f.wellbeing,
      habits: initial.habitDefs.map((h) => {
        const r = f.habits.find((x) => x.habitId === h.id);
        return { habitId: h.id, status: r?.status ?? null, value: r?.value ?? null, cravings: r?.cravings ?? null, trigger: r?.trigger ?? null, note: r?.note ?? null };
      }),
      reflection: f.reflection,
      metrics: Object.fromEntries(initial.metricDefs.map((m) => [m.key, f.metrics[m.key] ?? null])),
    };
    start(async () => {
      const r = await saveCheckinAction(payload);
      if (!r.ok) { setStatus("error"); setError(r.error); return; }
      localStorage.removeItem(lsKey);
      setStatus("saved");
      setDirty(false);
      setResult(r.data as any);
    });
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && status !== "saving" && !result) submit(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const durationMin = sleepDuration(f.sleep.bedtime, f.sleep.sleepOnset, f.sleep.wakeTime);

  if (result) return <SaveSummary result={result} date={initial.date} today={initial.today} />;

  return (
    <div className="max-w-3xl mx-auto">
      <header className="mb-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="micro text-accent">17 · DAILY TELEMETRY INPUT</div>
            <h1 className="text-2xl mt-1 font-medium">{initial.exists ? "Edit entry" : "Nightly check-in"} <span className="font-mono text-ink-2 text-lg num">{fmtDate(initial.date, "long")}</span></h1>
          </div>
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); const d = String(new FormData(e.currentTarget).get("d")); if (d) router.push(`/checkin?date=${d}`); }}>
            <History size={14} className="text-ink-3" />
            <input name="d" type="date" defaultValue={initial.date} max={initial.today} className="input py-1 text-xs w-[150px]" aria-label="Entry date" />
            <Button size="sm" type="submit">Open</Button>
          </form>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <div className="flex-1 h-px bg-line relative"><motion.div className="absolute inset-y-0 left-0 bg-accent" animate={{ width: `${progress * 100}%` }} /></div>
          <span className="font-mono text-[11px] num text-ink-2">{Math.round(progress * 100)}% COMPLETE</span>
        </div>
        <nav aria-label="Check-in steps" className="mt-3 grid grid-cols-7 gap-1">
          {STEPS.map((s, i) => (
            <button key={s.key} onClick={() => go(i)} aria-current={i === step ? "step" : undefined} className={cn("text-left border-t-2 pt-1.5 transition-colors", i === step ? "border-accent" : filled(s.key) ? "border-pos/60" : "border-line")}>
              <span className={cn("micro flex items-center gap-1", i === step && "text-ink")}>{filled(s.key) ? <Check size={10} className="text-pos" /> : <CircleDashed size={10} />}{s.code}</span>
              <span className="hidden md:block text-[11px] text-ink-2 truncate">{s.title}</span>
            </button>
          ))}
        </nav>
      </header>

      <AnimatePresence>
        {recover && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="panel border-info/40 p-3 mb-4 flex flex-wrap items-center gap-3 text-sm" role="alert">
            <span className="flex-1">An unsaved draft from <span className="font-mono num">{new Date(recover.at).toLocaleString()}</span> was recovered.</span>
            <Button size="sm" variant="primary" onClick={() => { setF(recover.payload); setRecover(null); setDirty(true); }}>Restore draft</Button>
            <Button size="sm" variant="ghost" onClick={() => { localStorage.removeItem(lsKey); discardDraftAction(initial.date); setRecover(null); }}>Discard</Button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="panel panel-ticks relative overflow-hidden">
        <div className="scanline opacity-30" />
        <AnimatePresence mode="wait" custom={dir}>
          <motion.section
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: dir * 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -28 }}
            transition={{ duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }}
            className="p-5 md:p-6 space-y-5"
            aria-labelledby="step-title"
          >
            <div className="flex items-baseline justify-between">
              <h2 id="step-title" className="text-lg"><span className="font-mono text-accent mr-2">{STEPS[step].code}</span>{STEPS[step].title}</h2>
              <span className="micro">ALL FIELDS OPTIONAL · SKIPPED ≠ ZERO</span>
            </div>

            {step === 0 && (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <TimeField label="Went to bed" value={f.sleep.bedtime} onChange={(v) => set("sleep", "bedtime", v)} />
                  <TimeField label="Fell asleep (approx.)" value={f.sleep.sleepOnset} onChange={(v) => set("sleep", "sleepOnset", v)} />
                  <TimeField label="Woke up" value={f.sleep.wakeTime} onChange={(v) => set("sleep", "wakeTime", v)} />
                </div>
                <div className="flex items-center gap-3 border border-line px-3 py-2 bg-bg">
                  <span className="micro">CALCULATED DURATION</span>
                  <span className="font-mono text-lg num text-accent">{durationMin == null ? "—" : fmtHours(durationMin)}</span>
                  <span className="text-[11px] text-ink-3 ml-auto">From {f.sleep.sleepOnset ? "sleep onset" : "bedtime"} to wake · crosses midnight automatically</span>
                </div>
                <ScaleInput label="Sleep quality" value={f.sleep.quality} onChange={(v) => set("sleep", "quality", v)} low="Poor" high="Excellent" />
                <ScaleInput label="Morning energy" value={f.sleep.morningEnergy} onChange={(v) => set("sleep", "morningEnergy", v)} />
                <ScaleInput label="Overall recovery" value={f.sleep.recovery} onChange={(v) => set("sleep", "recovery", v)} low="Unrecovered" high="Fully recovered" />
                <Area label="Notes (optional)" value={f.sleep.notes} onChange={(v) => set("sleep", "notes", v)} />
              </>
            )}

            {step === 1 && (
              <>
                <YN label="Physical activity today?" value={f.activity.active} onChange={(v) => set("activity", "active", v)} yes="Active" no="Rest day" />
                {f.activity.active === false && <p className="text-xs text-ink-2 border-l border-pos/50 pl-2">Rest days are a legitimate part of a healthy routine.</p>}
                {f.activity.active !== false && (
                  <div className="grid grid-cols-2 gap-3">
                    <TextF label="Type of activity" value={f.activity.activityType} onChange={(v) => set("activity", "activityType", v)} list="act-types" />
                    <NumF label="Duration (min)" value={f.activity.durationMin} onChange={(v) => set("activity", "durationMin", v)} min={0} max={1440} />
                    <datalist id="act-types">{["Walking", "Running", "Strength", "Cycling", "Basketball", "Football", "Swimming", "Yoga", "Stretching"].map((x) => <option key={x} value={x} />)}</datalist>
                  </div>
                )}
                {f.activity.active !== false && <ScaleInput label="Enjoyment" value={f.activity.enjoyment} onChange={(v) => set("activity", "enjoyment", v)} />}
                <ScaleInput label="Energy during the day" value={f.activity.energy} onChange={(v) => set("activity", "energy", v)} />
                <ScaleInput label="Physical discomfort" value={f.activity.discomfort} onChange={(v) => set("activity", "discomfort", v)} min={0} max={10} low="None" high="Severe" />
                {(f.activity.discomfort ?? 0) >= 6 && <p className="text-xs text-warn border-l border-warn/50 pl-2">Please don't train through pain. If discomfort persists or is severe, talk to a parent/guardian and a healthcare professional.</p>}
                <YN label="Did you need extra recovery?" value={f.activity.recoveryNeeded} onChange={(v) => set("activity", "recoveryNeeded", v)} />
                <Tri label="Regular meals today?" value={f.activity.regularMeals} onChange={(v) => set("activity", "regularMeals", v)} />
              </>
            )}

            {step === 2 && (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <NumF label="Job (h)" value={f.productivity.jobHours} onChange={(v) => set("productivity", "jobHours", v)} step={0.25} max={24} />
                  <NumF label="Business (h)" value={f.productivity.businessHours} onChange={(v) => set("productivity", "businessHours", v)} step={0.25} max={24} />
                  <NumF label="Learning (h)" value={f.productivity.learningHours} onChange={(v) => set("productivity", "learningHours", v)} step={0.25} max={24} />
                  <NumF label="Household (h)" value={f.productivity.householdHours} onChange={(v) => set("productivity", "householdHours", v)} step={0.25} max={24} />
                  <NumF label="Focused work (min)" value={f.productivity.focusMin} onChange={(v) => set("productivity", "focusMin", v)} max={1440} />
                  <NumF label="Recreational screen (min)" value={f.productivity.screenMin} onChange={(v) => set("productivity", "screenMin", v)} max={1440} />
                  <NumF label="Important tasks planned" value={f.productivity.tasksPlanned} onChange={(v) => set("productivity", "tasksPlanned", v)} max={500} />
                  <NumF label="Important tasks completed" value={f.productivity.tasksCompleted} onChange={(v) => set("productivity", "tasksCompleted", v)} max={500} />
                </div>
                <TextF label="Distractions (comma-separated)" value={f.productivity.distractions} onChange={(v) => set("productivity", "distractions", v)} placeholder="e.g. phone, noise" />
                <Tri label="Planned priorities completed?" value={f.productivity.prioritiesDone} onChange={(v) => set("productivity", "prioritiesDone", v)} />
                <YN label="Started the day with a written task list?" value={f.productivity.usedTaskList} onChange={(v) => set("productivity", "usedTaskList", v)} />
              </>
            )}

            {step === 3 && (
              <>
                <p className="text-xs text-ink-2">Optional daily totals in {initial.currency}. For itemised transactions use <Link href="/finance?new=tx" className="text-accent">Financial Intelligence</Link>. Re-saving this date replaces these totals instead of duplicating them.</p>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <NumF label="Employment income" value={f.finance.employmentIncome} onChange={(v) => set("finance", "employmentIncome", v)} step={0.01} />
                  <NumF label="Personal expenses" value={f.finance.personalExpenses} onChange={(v) => set("finance", "personalExpenses", v)} step={0.01} />
                  <NumF label="Savings contributions" value={f.finance.savings} onChange={(v) => set("finance", "savings", v)} step={0.01} />
                  <NumF label="Other inflow" value={f.finance.otherIn} onChange={(v) => set("finance", "otherIn", v)} step={0.01} />
                  <NumF label="Other outflow" value={f.finance.otherOut} onChange={(v) => set("finance", "otherOut", v)} step={0.01} />
                </div>
                <div className="border-t border-line pt-4 grid grid-cols-2 md:grid-cols-3 gap-3">
                  <NumF label="Business revenue" value={f.finance.businessRevenue} onChange={(v) => set("finance", "businessRevenue", v)} step={0.01} />
                  <NumF label="Business expenses" value={f.finance.businessExpenses} onChange={(v) => set("finance", "businessExpenses", v)} step={0.01} />
                  {initial.businesses.length > 0 && (
                    <div className="space-y-1.5">
                      <label className="label block" htmlFor="biz">Business</label>
                      <select id="biz" className="input" value={f.finance.businessId ?? ""} onChange={(e) => set("finance", "businessId", e.target.value ? Number(e.target.value) : null)}>
                        <option value="">Unassigned</option>
                        {initial.businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-ink-3">Transfers between your own accounts are not income. Record them as transfers in Finance.</p>
              </>
            )}

            {step === 4 && (
              <>
                <p className="text-[11px] text-ink-3 border-l border-line pl-2">Personal observations on neutral scales — not medical or psychological assessments.</p>
                <ScaleInput label="Mood" value={f.wellbeing.mood} onChange={(v) => set("wellbeing", "mood", v)} />
                <ScaleInput label="Stress" value={f.wellbeing.stress} onChange={(v) => set("wellbeing", "stress", v)} low="Calm" high="Very stressed" />
                <ScaleInput label="Motivation" value={f.wellbeing.motivation} onChange={(v) => set("wellbeing", "motivation", v)} />
                <ScaleInput label="Sense of connection" value={f.wellbeing.connection} onChange={(v) => set("wellbeing", "connection", v)} />
                <ScaleInput label="Overall satisfaction with the day" value={f.wellbeing.satisfaction} onChange={(v) => set("wellbeing", "satisfaction", v)} />
                <YN label="Meaningful social interaction?" value={f.wellbeing.meaningfulInteraction} onChange={(v) => set("wellbeing", "meaningfulInteraction", v)} />
                <div className="grid grid-cols-3 gap-3">
                  <NumF label="Relaxing (min)" value={f.wellbeing.relaxMin} onChange={(v) => set("wellbeing", "relaxMin", v)} max={1440} />
                  <NumF label="Time with others (min)" value={f.wellbeing.socialMin} onChange={(v) => set("wellbeing", "socialMin", v)} max={1440} />
                  <NumF label="Conversations" value={f.wellbeing.conversations} onChange={(v) => set("wellbeing", "conversations", v)} max={200} />
                </div>
                <ScaleInput label="Communication comfort" value={f.wellbeing.commComfort} onChange={(v) => set("wellbeing", "commComfort", v)} low="Uneasy" high="At ease" />
                <div className="grid md:grid-cols-2 gap-3">
                  <TextF label="Stressors (comma-separated)" value={f.wellbeing.stressors} onChange={(v) => set("wellbeing", "stressors", v)} />
                  <TextF label="What helped (comma-separated)" value={f.wellbeing.copingStrategies} onChange={(v) => set("wellbeing", "copingStrategies", v)} />
                </div>
                {(f.wellbeing.mood ?? 10) <= 3 && (f.wellbeing.stress ?? 0) >= 8 && (
                  <p className="text-xs text-info border-l border-info/50 pl-2">That sounds like a hard day. Talking to someone you trust — a parent, guardian, teacher, friend or counsellor — can help. If you ever feel unsafe, contact emergency services or a crisis line (in the US, call or text 988).</p>
                )}
              </>
            )}

            {step === 5 && (
              <>
                {initial.habitDefs.length === 0 && <p className="text-sm text-ink-3">No habits configured. <Link href="/habits?new=1" className="text-accent">Create one</Link>.</p>}
                <ul className="space-y-2">
                  {initial.habitDefs.map((h) => {
                    const r = f.habits.find((x) => x.habitId === h.id);
                    return (
                      <li key={h.id} className="border border-line p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm">{h.name}{h.cessation && <Tag tone="info">progress over time</Tag>}</span>
                          <Segmented size="sm" label={h.name} value={(r?.status as any) ?? null} onChange={(v) => setHabit(h.id, { status: r?.status === v ? null : v })} options={[{ value: "done", label: "Completed" }, { value: "partial", label: "Partial" }, { value: "missed", label: "Not done" }, { value: "na", label: "N/A" }]} />
                        </div>
                        {["quantity", "duration", "frequency", "rating"].includes(h.measurement) && (
                          <div className="flex items-center gap-2">
                            <input type="number" className="input w-28 font-mono py-1" aria-label={`${h.name} value`} value={r?.value ?? ""} onChange={(e) => setHabit(h.id, { value: e.target.value === "" ? null : Number(e.target.value) })} />
                            <span className="text-xs text-ink-3">{h.unit ?? ""}{h.target != null ? ` · target ${h.target}` : ""}</span>
                          </div>
                        )}
                        {h.measurement === "select" && h.options.length > 0 && (
                          <select className="input py-1 w-auto" value={r?.note ?? ""} onChange={(e) => setHabit(h.id, { note: e.target.value || null })} aria-label={`${h.name} option`}>
                            <option value="">—</option>{h.options.map((o) => <option key={o}>{o}</option>)}
                          </select>
                        )}
                        {h.cessation && (
                          <div className="grid md:grid-cols-2 gap-3">
                            <ScaleInput label="Cravings" value={r?.cravings ?? null} onChange={(v) => setHabit(h.id, { cravings: v })} min={0} max={10} low="None" high="Strong" />
                            <TextF label="Triggers noticed" value={r?.trigger} onChange={(v) => setHabit(h.id, { trigger: v || null })} placeholder="e.g. stress, after meals" />
                            {r?.status === "missed" && <p className="text-xs text-ink-2 md:col-span-2 border-l border-info/50 pl-2">A setback is information, not failure — your progress so far still counts. Noting the trigger helps plan for next time.</p>}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {initial.metricDefs.length > 0 && (
                  <div className="border-t border-line pt-4 space-y-3">
                    <div className="micro">CUSTOM METRICS</div>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      {initial.metricDefs.map((m) => (
                        m.inputType === "boolean" ? (
                          <YN key={m.key} label={m.name} value={f.metrics[m.key] == null ? null : f.metrics[m.key] === 1} onChange={(v) => { setDirty(true); setF((s) => ({ ...s, metrics: { ...s.metrics, [m.key]: v == null ? null : v ? 1 : 0 } })); }} />
                        ) : (
                          <NumF key={m.key} label={`${m.name}${m.unit ? ` (${m.unit})` : ""}`} value={f.metrics[m.key]} min={m.min ?? undefined} max={m.max ?? undefined} step={m.precision ? 10 ** -m.precision : 1} onChange={(v) => { setDirty(true); setF((s) => ({ ...s, metrics: { ...s.metrics, [m.key]: v } })); }} />
                        )
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {step === 6 && (
              <>
                <Area label="What went well today?" value={f.reflection.wentWell} onChange={(v) => set("reflection", "wentWell", v)} />
                <Area label="What held you back?" value={f.reflection.heldBack} onChange={(v) => set("reflection", "heldBack", v)} />
                <Area label="What did you learn?" value={f.reflection.learned} onChange={(v) => set("reflection", "learned", v)} />
                <Area label="One adjustment for tomorrow?" value={f.reflection.adjustment} onChange={(v) => set("reflection", "adjustment", v)} />
                <p className="text-[11px] text-ink-3">Journal text stays in your local database. It is never sent to any AI service unless you explicitly enable that in Settings → Privacy and approve each request.</p>
              </>
            )}
          </motion.section>
        </AnimatePresence>

        <footer className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3 bg-bg-2">
          <Button variant="ghost" onClick={() => go(step - 1)} disabled={step === 0}><ArrowLeft size={13} /> Back</Button>
          <span className="micro flex-1 text-center">{draftAt ? `DRAFT AUTOSAVED ${draftAt}` : dirty ? "DRAFT SAVED LOCALLY" : ""}</span>
          {step < STEPS.length - 1 && <Button variant="ghost" onClick={() => go(step + 1)}>Skip</Button>}
          {step < STEPS.length - 1 ? (
            <Button variant="outline" onClick={() => go(step + 1)}>Next <ArrowRight size={13} /></Button>
          ) : null}
          <Button variant="primary" onClick={submit} disabled={status === "saving"} aria-keyshortcuts="Control+Enter">
            <Save size={13} /> {status === "saving" ? "Saving…" : initial.exists ? "Save changes" : "Save entry"}
          </Button>
        </footer>
      </div>
      {status === "error" && <div role="alert" className="mt-3 panel border-alert/50 p-3 text-sm text-alert">Not saved: {error} Your answers are still here and in the local draft.</div>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1 items-center micro">RECENT:{initial.recentDates.map((d) => <Link key={d} href={`/checkin?date=${d}`} className={cn("font-mono num px-1.5 py-0.5 border", d === initial.date ? "border-accent/60 text-accent" : "border-line hover:text-ink")}>{d.slice(5)}</Link>)}</div>
        {initial.exists && <ConfirmButton prompt="Click again to delete this day" onConfirm={() => start(async () => { await deleteCheckinAction(initial.date); router.push("/"); })}><Trash2 size={12} /> Delete entry</ConfirmButton>}
      </div>
    </div>
  );
}

function SaveSummary({ result, date, today }: { result: { systems: string[]; summary: string[]; observations: { code: string; title: string; observation: string }[]; created: boolean }; date: string; today: string }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.97, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.2, 0.7, 0.2, 1] }} className="max-w-2xl mx-auto">
      <div className="panel panel-ticks p-6 relative overflow-hidden">
        <motion.div className="absolute inset-x-0 top-0 h-px bg-accent" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.8 }} />
        <div className="micro text-pos flex items-center gap-2"><Check size={12} /> STORED IN LOCAL DATABASE · VERIFIED</div>
        <h1 className="text-2xl mt-2">Telemetry {result.created ? "recorded" : "updated"} for <span className="font-mono num">{date}</span></h1>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {result.systems.map((s, i) => (
            <motion.span key={s} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.08 }}><Tag tone="accent">{s}</Tag></motion.span>
          ))}
        </div>
        {result.summary.length > 0 && (
          <ul className="mt-5 space-y-1.5">{result.summary.map((s) => <li key={s} className="text-sm font-mono num text-ink-2">› {s}</li>)}</ul>
        )}
        {result.observations.length > 0 && (
          <div className="mt-5 border-t border-line pt-4 space-y-2">
            <div className="micro">CURRENT OBSERVATIONS</div>
            {result.observations.map((o) => <div key={o.code} className="text-sm"><span className="font-mono text-[11px] text-ink-3 mr-2">{o.code}</span>{o.title}<div className="text-xs text-ink-3">{o.observation}</div></div>)}
          </div>
        )}
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href={`/?pulse=${result.systems.join(",")}`} className="bg-accent text-bg px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-[.12em]">View updated systems</Link>
          <Link href={`/checkin?date=${date}`} className="border border-line px-3.5 py-2 font-mono text-[11px] uppercase tracking-[.12em] hover:border-line-2">Edit again</Link>
          {date !== today && <Link href="/checkin" className="border border-line px-3.5 py-2 font-mono text-[11px] uppercase tracking-[.12em] hover:border-line-2">Today's check-in</Link>}
        </div>
      </div>
    </motion.div>
  );
}

/* Small field helpers that keep null distinct from zero */
function NumF({ label, value, onChange, step = 1, min = 0, max }: { label: string; value: any; onChange: (v: number | null) => void; step?: number; min?: number; max?: number }) {
  const id = label.replace(/\W+/g, "-").toLowerCase();
  return (
    <div className="space-y-1.5">
      <label className="label block" htmlFor={id}>{label}</label>
      <input id={id} type="number" inputMode="decimal" step={step} min={min} max={max} className="input font-mono num" value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} placeholder="—" />
    </div>
  );
}
function TextF({ label, value, onChange, placeholder, list }: { label: string; value: any; onChange: (v: string) => void; placeholder?: string; list?: string }) {
  const id = label.replace(/\W+/g, "-").toLowerCase();
  return (
    <div className="space-y-1.5">
      <label className="label block" htmlFor={id}>{label}</label>
      <input id={id} className="input" value={value ?? ""} list={list} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
function TimeField({ label, value, onChange }: { label: string; value: any; onChange: (v: string | null) => void }) {
  const id = label.replace(/\W+/g, "-").toLowerCase();
  return (
    <div className="space-y-1.5">
      <label className="label block" htmlFor={id}>{label}</label>
      <input id={id} type="time" className="input font-mono num" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} />
    </div>
  );
}
function Area({ label, value, onChange }: { label: string; value: any; onChange: (v: string) => void }) {
  const id = label.replace(/\W+/g, "-").toLowerCase();
  return (
    <div className="space-y-1.5">
      <label className="label block" htmlFor={id}>{label}</label>
      <textarea id={id} className="input min-h-[70px]" value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
function YN({ label, value, onChange, yes = "Yes", no = "No" }: { label: string; value: boolean | null | undefined; onChange: (v: boolean | null) => void; yes?: string; no?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="label">{label}</span>
      <Segmented size="sm" label={label} value={value == null ? null : value ? "y" : "n"} onChange={(v) => onChange((value === true && v === "y") || (value === false && v === "n") ? null : v === "y")} options={[{ value: "y", label: yes }, { value: "n", label: no }]} />
    </div>
  );
}
function Tri({ label, value, onChange }: { label: string; value: string | null | undefined; onChange: (v: string | null) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="label">{label}</span>
      <Segmented size="sm" label={label} value={(value as any) ?? null} onChange={(v) => onChange(value === v ? null : v)} options={[{ value: "yes", label: "Yes" }, { value: "partial", label: "Partly" }, { value: "no", label: "No" }]} />
    </div>
  );
}
