/** Before/after comparison for personal experiments. Descriptive only: no significance claims. */
import type { Ctx } from "./context";
import { allVariables } from "./variables";
import { addDays, type ISODate } from "@/lib/dates";
import { mean, valid, stdDev } from "@/lib/stats";

export interface ExperimentLite {
  id: number; name: string; startDate: string; endDate: string; baselineDays: number; variables: string[]; status: string;
}

export function analyzeExperiment(ctx: Ctx, e: ExperimentLite, events: { date: string; category: string; title: string }[], others: ExperimentLite[]) {
  const end: ISODate = e.endDate < ctx.today ? e.endDate : ctx.today;
  const bStart = addDays(e.startDate, -e.baselineDays);
  const bEnd = addDays(e.startDate, -1);
  const vars = allVariables(ctx);
  const rows = e.variables.map((key) => {
    const v = vars.find((x) => x.key === key);
    if (!v) return null;
    const base = ctx.days.filter((d) => d.date >= bStart && d.date <= bEnd).map(v.get);
    const exp = ctx.days.filter((d) => d.date >= e.startDate && d.date <= end).map(v.get);
    const bm = mean(base), em = mean(exp);
    const sd = stdDev([...base, ...exp]);
    return {
      key, label: v.label, unit: v.unit, direction: v.direction,
      baselineMean: bm, baselineN: valid(base).length, experimentMean: em, experimentN: valid(exp).length,
      diff: bm != null && em != null ? em - bm : null,
      // Standardised difference helps judge size relative to normal day-to-day variation.
      effect: bm != null && em != null && sd ? (em - bm) / sd : null,
      series: ctx.days.filter((d) => d.date >= bStart && d.date <= end).map((d) => ({ date: d.date, value: v.get(d), phase: d.date < e.startDate ? "baseline" : "experiment" })),
    };
  }).filter(Boolean) as NonNullable<ReturnType<typeof Array.prototype.find>>[];

  const confounders: string[] = [];
  for (const o of others) {
    if (o.id === e.id) continue;
    if (o.startDate <= end && o.endDate >= bStart) confounders.push(`Experiment "${o.name}" overlapped (${o.startDate} → ${o.endDate}).`);
  }
  for (const h of ctx.habits) if (h.schedule.effectiveFrom > bStart && h.schedule.effectiveFrom <= end) confounders.push(`Habit "${h.name}" started or changed schedule on ${h.schedule.effectiveFrom}.`);
  for (const g of ctx.goals) if (g.startDate > bStart && g.startDate <= end) confounders.push(`Goal "${g.name}" started on ${g.startDate}.`);
  for (const ev of events) if (ev.date >= bStart && ev.date <= end && (ev.category === "target" || ev.category === "custom" || ev.category === "milestone")) confounders.push(`${ev.date}: ${ev.title}`);
  const weekendMix = "Weekday/weekend mix, season, workload and expectation effects can all differ between periods.";
  return { baseline: { start: bStart, end: bEnd }, experiment: { start: e.startDate, end }, rows: rows as any[], confounders, generic: weekendMix };
}
