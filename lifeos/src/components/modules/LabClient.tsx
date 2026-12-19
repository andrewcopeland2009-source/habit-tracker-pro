"use client";
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { RotateCcw, Save, Trash2, Check } from "lucide-react";
import { Button, TextInput, Modal, DataKind } from "@/components/ui";
import { ActionButton, useAction } from "@/components/ui/actions";
import { simulate, diffSim, type LabParams } from "@/lib/simulation";
import { saveScenarioAction, deleteScenarioAction, adoptScenarioAction } from "@/app/actions/misc";
import { formatMoney } from "@/lib/money";
import { formatClock, parseClock } from "@/lib/time";
import { fmtDate, cn } from "@/lib/format";
import { TimeChart } from "@/components/charts";

type Key = keyof LabParams;
interface Ctl { key: Key; label: string; min: number; max: number; step: number; kind: "money" | "hours" | "min" | "clock" | "month"; group: string }
const CONTROLS: Ctl[] = [
  { key: "monthlyIncomeCents", label: "Monthly income", min: 0, max: 1000000, step: 1000, kind: "money", group: "FINANCE" },
  { key: "monthlySpendingCents", label: "Monthly spending", min: 0, max: 1000000, step: 1000, kind: "money", group: "FINANCE" },
  { key: "monthlySavingsCents", label: "Monthly savings contribution", min: 0, max: 500000, step: 500, kind: "money", group: "FINANCE" },
  { key: "savingsGoalCents", label: "Savings goal", min: 0, max: 5000000, step: 5000, kind: "money", group: "FINANCE" },
  { key: "purchaseCents", label: "Planned purchase", min: 0, max: 2000000, step: 1000, kind: "money", group: "FINANCE" },
  { key: "purchaseMonth", label: "Purchase in month", min: 1, max: 60, step: 1, kind: "month", group: "FINANCE" },
  { key: "businessRevenueCents", label: "Business revenue / mo", min: 0, max: 2000000, step: 1000, kind: "money", group: "BUSINESS" },
  { key: "businessExpensesCents", label: "Business expenses / mo", min: 0, max: 2000000, step: 1000, kind: "money", group: "BUSINESS" },
  { key: "adSpendCents", label: "Advertising / mo", min: 0, max: 500000, step: 500, kind: "money", group: "BUSINESS" },
  { key: "weeklyBusinessHours", label: "Business hours / week", min: 0, max: 60, step: 0.5, kind: "hours", group: "TIME" },
  { key: "weeklyLearningHours", label: "Learning hours / week", min: 0, max: 40, step: 0.5, kind: "hours", group: "TIME" },
  { key: "dailyScreenMin", label: "Recreational screen / day", min: 0, max: 600, step: 5, kind: "min", group: "TIME" },
  { key: "bedtime", label: "Bedtime", min: 18 * 60, max: 18 * 60 + 8 * 60, step: 15, kind: "clock", group: "SLEEP" },
  { key: "wakeTime", label: "Wake time", min: 4 * 60, max: 12 * 60, step: 15, kind: "clock", group: "SLEEP" },
];

export interface SavedScenario { id: number; name: string; params: LabParams; baseline: LabParams; createdAt: string }

function show(c: Ctl, v: number | string, cur: string) {
  if (c.kind === "money") return formatMoney(Number(v), cur);
  if (c.kind === "hours") return `${v} h`;
  if (c.kind === "min") return `${v} min`;
  if (c.kind === "month") return `M${v}`;
  return String(v);
}
const toNum = (c: Ctl, v: number | string) => (c.kind === "clock" ? (() => { const m = parseClock(String(v)) ?? 0; return c.key === "bedtime" && m < 12 * 60 ? m + 1440 : m; })() : Number(v));
const fromNum = (c: Ctl, n: number): number | string => (c.kind === "clock" ? formatClock(((n % 1440) + 1440) % 1440) : n);

export function Lab({ baseline, basis, saved, currency }: { baseline: LabParams; basis: Record<string, string>; saved: SavedScenario[]; currency: string }) {
  const [p, setP] = useState<LabParams>(baseline);
  const [loadedId, setLoadedId] = useState<number | undefined>();
  const [name, setName] = useState("");
  const [cmp, setCmp] = useState<number[]>([]);
  const [adoptOpen, setAdoptOpen] = useState(false);
  const { exec, pending } = useAction();
  const base = useMemo(() => simulate(baseline), [baseline]);
  const next = useMemo(() => simulate(p), [p]);
  const d = diffSim(base, next);
  const m = (v: number, sign = false) => formatMoney(v, currency, { sign });
  const changed = CONTROLS.filter((c) => p[c.key] !== baseline[c.key]);
  const series = base.savingsSeries.map((b, i) => ({ d: `M${b.month}`, base: b.balanceCents / 100, prop: next.savingsSeries[i].balanceCents / 100 }));
  const groups = [...new Set(CONTROLS.map((c) => c.group))];
  const adoptable = { monthlySavingsCents: p.monthlySavingsCents, screenMinPerDay: p.dailyScreenMin, bedtime: p.bedtime, wakeTime: p.wakeTime, learningHoursPerWeek: p.weeklyLearningHours };

  return (
    <div className="space-y-4">
      <div className="grid xl:grid-cols-[minmax(320px,420px)_1fr] gap-4">
        <div className="panel panel-ticks p-4 space-y-4">
          <div className="flex items-center justify-between"><span className="label">Parameters</span><Button size="sm" variant="ghost" onClick={() => { setP(baseline); setLoadedId(undefined); }}><RotateCcw size={11} />Reset to baseline</Button></div>
          {groups.map((g) => (
            <fieldset key={g} className="space-y-2">
              <legend className="micro text-accent mb-1">{g}</legend>
              {CONTROLS.filter((c) => c.group === g).map((c) => {
                const v = p[c.key], bv = baseline[c.key];
                const n = toNum(c, v), bn = toNum(c, bv);
                const pct = (x: number) => ((x - c.min) / (c.max - c.min)) * 100;
                return (
                  <div key={c.key}>
                    <div className="flex justify-between text-xs"><label htmlFor={`lab-${c.key}`} className="text-ink-2">{c.label}</label><span className={cn("font-mono num", v !== bv && "text-accent")}>{show(c, v, currency)}</span></div>
                    <div className="relative">
                      <div className="absolute top-[10px] h-[2px] bg-accent/50 pointer-events-none" style={{ left: `${Math.min(pct(n), pct(bn))}%`, width: `${Math.abs(pct(n) - pct(bn))}%` }} />
                      <div className="absolute top-[6px] w-px h-[10px] bg-ink-3 pointer-events-none" style={{ left: `${pct(bn)}%` }} title="Baseline" />
                      <input id={`lab-${c.key}`} type="range" className="slider relative" min={c.min} max={Math.max(c.max, n, bn)} step={c.step} value={n} onChange={(e) => setP((x) => ({ ...x, [c.key]: fromNum(c, Number(e.target.value)) }))} />
                    </div>
                    {basis[c.key] && <div className="text-[10px] text-ink-3">baseline {show(c, bv, currency)} · {basis[c.key]}</div>}
                  </div>
                );
              })}
            </fieldset>
          ))}
        </div>
        <div className="space-y-4">
          <div className="panel p-4">
            <div className="flex items-center justify-between mb-3"><span className="label">Baseline vs proposed</span><DataKind kind="simulation" /></div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              {[
                ["Monthly cash flow", m(base.monthlyCashFlowCents), m(next.monthlyCashFlowCents), d.cashFlowDelta, (x: number) => m(x, true)],
                ["Business profit / mo", m(base.bizProfitCents), m(next.bizProfitCents), d.bizProfitDelta, (x: number) => m(x, true)],
                ["Savings in 12 months", m(base.savingsSeries[12].balanceCents), m(next.savingsSeries[12].balanceCents), d.savings12Delta, (x: number) => m(x, true)],
                ["Savings goal reached", base.goalMonth == null ? "not in 5y" : `month ${base.goalMonth}`, next.goalMonth == null ? "not in 5y" : `month ${next.goalMonth}`, base.goalMonth != null && next.goalMonth != null ? base.goalMonth - next.goalMonth : 0, (x: number) => (x ? `${x > 0 ? x + " mo sooner" : -x + " mo later"}` : "—")],
                ["Sleep window", `${(base.sleepWindowMin / 60).toFixed(2)} h`, `${(next.sleepWindowMin / 60).toFixed(2)} h`, d.sleepWindowDelta, (x: number) => `${x >= 0 ? "+" : ""}${x} min`],
                ["Screen hours freed / week", "—", `${d.screenHoursFreedPerWeek.toFixed(1)} h`, d.screenHoursFreedPerWeek, (x: number) => `${x >= 0 ? "+" : ""}${x.toFixed(1)} h`],
                ["Learning hours / year", `${base.yearlyLearningHours}`, `${next.yearlyLearningHours}`, d.learningHoursPerYearDelta, (x: number) => `${x >= 0 ? "+" : ""}${x.toFixed(0)} h`],
                ["Business hours / year", `${base.yearlyBusinessHours}`, `${next.yearlyBusinessHours}`, next.yearlyBusinessHours - base.yearlyBusinessHours, (x: number) => `${x >= 0 ? "+" : ""}${x.toFixed(0)} h`],
              ].map(([label, b, n, delta, f]) => (
                <div key={label as string} className="border border-line p-2">
                  <div className="micro">{label as string}</div>
                  <div className="flex items-baseline justify-between gap-2 mt-1"><span className="text-xs text-ink-3 font-mono">{b as string}</span><span className="font-mono num">{n as string}</span></div>
                  <motion.div key={String(delta)} initial={{ opacity: 0.3 }} animate={{ opacity: 1 }} className={cn("font-mono text-xs num", (delta as number) > 0 ? "text-pos" : (delta as number) < 0 ? "text-warn" : "text-ink-3")}>{(f as (x: number) => string)(delta as number)}</motion.div>
                </div>
              ))}
            </div>
          </div>
          <div className="panel p-4">
            <div className="label mb-2">Savings balance · 5 years</div>
            <TimeChart data={series} yDomain={["auto", "auto"]} fmt={(v) => formatMoney(v * 100, currency, { compact: true })} target={p.savingsGoalCents / 100} targetLabel="GOAL" series={[{ key: "base", label: "Baseline", color: "#59616D", dashed: true }, { key: "prop", label: "Proposed", color: "#D9FF43" }]} />
            <p className="text-xs text-ink-3 mt-2">SIMULATION · arithmetic on constant monthly amounts; no investment returns, inflation or taxes. Sleep and screen-time changes are shown as time only — LIFE//OS does not predict mood, energy or health effects from them. Nothing here changes your records.</p>
          </div>
          <div className="panel p-4 flex flex-wrap items-end gap-2">
            <div className="w-56"><TextInput label="Scenario name" value={name} onChange={(e) => setName(e.target.value)} placeholder={changed.length ? `${changed.length} change(s)` : "name"} /></div>
            <Button variant="outline" disabled={pending || !name.trim()} onClick={() => exec(() => saveScenarioAction(name, p, baseline, loadedId), { onOk: () => setName("") })}><Save size={12} />{loadedId ? "Update scenario" : "Save scenario"}</Button>
            <Button variant="primary" disabled={!changed.length} onClick={() => setAdoptOpen(true)}><Check size={12} />Adopt as targets…</Button>
            <span className="text-xs text-ink-3">{changed.length ? `Changed: ${changed.map((c) => c.label).join(", ")}` : "No changes from baseline."}</span>
          </div>
        </div>
      </div>

      <div className="panel p-4">
        <div className="flex items-center justify-between mb-2"><span className="label">Saved scenarios</span><span className="micro">select two to compare</span></div>
        {saved.length === 0 ? <p className="text-sm text-ink-3">No saved scenarios.</p> : (
          <ul className="divide-y divide-line/60">
            {saved.map((s) => (
              <li key={s.id} className="py-2 flex items-center gap-2 text-sm">
                <input type="checkbox" aria-label={`Compare ${s.name}`} checked={cmp.includes(s.id)} onChange={(e) => setCmp((x) => (e.target.checked ? [...x, s.id].slice(-2) : x.filter((y) => y !== s.id)))} />
                <span className="flex-1">{s.name}</span><span className="micro">{fmtDate(s.createdAt.slice(0, 10))}</span>
                <Button size="sm" variant="ghost" onClick={() => { setP({ ...baseline, ...s.params }); setLoadedId(s.id); setName(s.name); }}>Load</Button>
                <ActionButton variant="ghost" run={() => deleteScenarioAction(s.id)} confirm="Delete?"><Trash2 size={12} /></ActionButton>
              </li>
            ))}
          </ul>
        )}
        {cmp.length === 2 && (() => {
          const [a, b] = cmp.map((id) => saved.find((s) => s.id === id)!);
          const sa = simulate({ ...baseline, ...a.params }), sb = simulate({ ...baseline, ...b.params });
          return (
            <table className="w-full text-sm mt-3">
              <thead><tr className="micro text-left border-b border-line"><th className="py-1 font-normal">Output</th><th className="font-normal">{a.name}</th><th className="font-normal">{b.name}</th></tr></thead>
              <tbody className="font-mono num">
                <tr className="border-b border-line/50"><td className="py-1 font-sans">Monthly cash flow</td><td>{m(sa.monthlyCashFlowCents)}</td><td>{m(sb.monthlyCashFlowCents)}</td></tr>
                <tr className="border-b border-line/50"><td className="py-1 font-sans">Savings at 12 mo</td><td>{m(sa.savingsSeries[12].balanceCents)}</td><td>{m(sb.savingsSeries[12].balanceCents)}</td></tr>
                <tr className="border-b border-line/50"><td className="py-1 font-sans">Goal month</td><td>{sa.goalMonth ?? "—"}</td><td>{sb.goalMonth ?? "—"}</td></tr>
                <tr className="border-b border-line/50"><td className="py-1 font-sans">Business profit / mo</td><td>{m(sa.bizProfitCents)}</td><td>{m(sb.bizProfitCents)}</td></tr>
                <tr><td className="py-1 font-sans">Sleep window</td><td>{(sa.sleepWindowMin / 60).toFixed(2)} h</td><td>{(sb.sleepWindowMin / 60).toFixed(2)} h</td></tr>
              </tbody>
            </table>
          );
        })()}
      </div>

      <Modal open={adoptOpen} onClose={() => setAdoptOpen(false)} title="Adopt scenario values as targets">
        <p className="text-sm text-ink-2 mb-3">These values will replace your current targets in Settings. Historical records are not changed, and the change is logged on your timeline.</p>
        <ul className="text-sm space-y-1 mb-4 font-mono">
          <li>Monthly savings target → {m(adoptable.monthlySavingsCents)}</li>
          <li>Screen-time limit → {adoptable.screenMinPerDay} min/day</li>
          <li>Bedtime target → {adoptable.bedtime} · Wake target → {adoptable.wakeTime}</li>
          <li>Learning target → {adoptable.learningHoursPerWeek} h/week</li>
        </ul>
        <div className="flex gap-2"><Button variant="primary" disabled={pending} onClick={() => exec(() => adoptScenarioAction(adoptable), { onOk: () => setAdoptOpen(false) })}>Confirm adoption</Button><Button variant="ghost" onClick={() => setAdoptOpen(false)}>Cancel</Button></div>
      </Modal>
    </div>
  );
}
