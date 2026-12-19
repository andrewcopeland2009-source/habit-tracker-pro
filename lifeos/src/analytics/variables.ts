/** Registry of daily variables that analytics, correlations, experiments and charts can address by key. */
import type { DayRecord } from "@/lib/types";
import type { Ctx } from "./context";
import { parseClock, bedtimeAxis } from "@/lib/time";
import type { SystemKey } from "@/lib/systems";

export interface VariableDef {
  key: string;
  label: string;
  unit: string;
  system: SystemKey;
  direction: "up" | "down" | "neutral";
  get: (d: DayRecord) => number | null;
}

const ypn = (v: string | null | undefined) => (v === "yes" ? 1 : v === "partial" ? 0.5 : v === "no" ? 0 : null);
const b01 = (v: boolean | null | undefined) => (v === true ? 1 : v === false ? 0 : null);
const n = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export const VARIABLES: VariableDef[] = [
  { key: "sleep.duration", label: "Sleep duration", unit: "h", system: "health", direction: "neutral", get: (d) => (d.sleep?.durationMin != null ? d.sleep.durationMin / 60 : null) },
  { key: "sleep.quality", label: "Sleep quality", unit: "/10", system: "health", direction: "up", get: (d) => n(d.sleep?.quality) },
  { key: "sleep.morningEnergy", label: "Morning energy", unit: "/10", system: "recovery", direction: "up", get: (d) => n(d.sleep?.morningEnergy) },
  { key: "sleep.recovery", label: "Recovery", unit: "/10", system: "recovery", direction: "up", get: (d) => n(d.sleep?.recovery) },
  { key: "sleep.bedtime", label: "Bedtime (min from midnight)", unit: "min", system: "health", direction: "neutral", get: (d) => { const b = parseClock(d.sleep?.bedtime); return b == null ? null : bedtimeAxis(b); } },
  { key: "act.active", label: "Physically active", unit: "0/1", system: "fitness", direction: "neutral", get: (d) => b01(d.activity?.active) },
  { key: "act.duration", label: "Activity duration", unit: "min", system: "fitness", direction: "neutral", get: (d) => (d.activity?.active === false ? 0 : n(d.activity?.durationMin)) },
  { key: "act.enjoyment", label: "Activity enjoyment", unit: "/10", system: "fitness", direction: "up", get: (d) => n(d.activity?.enjoyment) },
  { key: "act.energy", label: "Daytime energy", unit: "/10", system: "fitness", direction: "up", get: (d) => n(d.activity?.energy) },
  { key: "act.discomfort", label: "Physical discomfort", unit: "/10", system: "fitness", direction: "down", get: (d) => n(d.activity?.discomfort) },
  { key: "act.meals", label: "Regular meals", unit: "0–1", system: "health", direction: "up", get: (d) => ypn(d.activity?.regularMeals) },
  { key: "prod.jobHours", label: "Job hours", unit: "h", system: "productivity", direction: "neutral", get: (d) => n(d.productivity?.jobHours) },
  { key: "prod.businessHours", label: "Business hours", unit: "h", system: "business", direction: "neutral", get: (d) => n(d.productivity?.businessHours) },
  { key: "prod.workHours", label: "Total work hours (job + business)", unit: "h", system: "productivity", direction: "neutral", get: (d) => { const a = n(d.productivity?.jobHours); const b = n(d.productivity?.businessHours); return a == null && b == null ? null : (a ?? 0) + (b ?? 0); } },
  { key: "prod.learningHours", label: "Learning hours", unit: "h", system: "learning", direction: "neutral", get: (d) => n(d.productivity?.learningHours) },
  { key: "prod.focusMin", label: "Focused work", unit: "min", system: "productivity", direction: "up", get: (d) => n(d.productivity?.focusMin) },
  { key: "prod.screenMin", label: "Recreational screen time", unit: "min", system: "productivity", direction: "neutral", get: (d) => n(d.productivity?.screenMin) },
  { key: "prod.tasksCompleted", label: "Important tasks completed", unit: "tasks", system: "productivity", direction: "up", get: (d) => n(d.productivity?.tasksCompleted) },
  { key: "prod.priorityRate", label: "Planned priorities completed", unit: "0–1", system: "productivity", direction: "up", get: (d) => ypn(d.productivity?.prioritiesDone) },
  { key: "prod.usedTaskList", label: "Started with a written task list", unit: "0/1", system: "productivity", direction: "neutral", get: (d) => b01(d.productivity?.usedTaskList) },
  { key: "mind.mood", label: "Mood", unit: "/10", system: "mind", direction: "up", get: (d) => n(d.wellbeing?.mood) },
  { key: "mind.stress", label: "Stress", unit: "/10", system: "mind", direction: "down", get: (d) => n(d.wellbeing?.stress) },
  { key: "mind.motivation", label: "Motivation", unit: "/10", system: "mind", direction: "up", get: (d) => n(d.wellbeing?.motivation) },
  { key: "mind.connection", label: "Sense of connection", unit: "/10", system: "social", direction: "up", get: (d) => n(d.wellbeing?.connection) },
  { key: "mind.satisfaction", label: "Day satisfaction", unit: "/10", system: "mind", direction: "up", get: (d) => n(d.wellbeing?.satisfaction) },
  { key: "mind.relaxMin", label: "Relaxation", unit: "min", system: "mind", direction: "neutral", get: (d) => n(d.wellbeing?.relaxMin) },
  { key: "social.socialMin", label: "Social time", unit: "min", system: "social", direction: "neutral", get: (d) => n(d.social?.socialMin) },
  { key: "social.commComfort", label: "Communication comfort", unit: "/10", system: "social", direction: "up", get: (d) => n(d.social?.commComfort) },
  { key: "social.meaningful", label: "Meaningful interaction", unit: "0/1", system: "social", direction: "neutral", get: (d) => b01(d.wellbeing?.meaningfulInteraction) },
];

export const VAR_BY_KEY = Object.fromEntries(VARIABLES.map((v) => [v.key, v]));

/** Variables available in a context, including habit completion and custom metrics. */
export function allVariables(ctx: Ctx): VariableDef[] {
  const habitDaily = new Map<string, { done: number; n: number }>();
  for (const r of ctx.habitRecords) {
    if (r.status === "na") continue;
    const e = habitDaily.get(r.date) ?? { done: 0, n: 0 };
    e.n++;
    e.done += r.status === "done" ? 1 : r.status === "partial" ? 0.5 : 0;
    habitDaily.set(r.date, e);
  }
  const extra: VariableDef[] = [
    { key: "habits.completion", label: "Habit completion (share of recorded)", unit: "0–1", system: "habits", direction: "up", get: (d) => { const e = habitDaily.get(d.date); return e && e.n ? e.done / e.n : null; } },
  ];
  for (const m of ctx.metrics.filter((m) => !m.archived)) {
    const obs = new Map(ctx.observations.filter((o) => o.metricId === m.id).map((o) => [o.date, o.value]));
    extra.push({
      key: `metric.${m.key}`, label: m.name, unit: m.unit ?? "", system: (m.category as SystemKey) ?? "habits",
      direction: (m.direction as VariableDef["direction"]) ?? "neutral", get: (d) => obs.get(d.date) ?? null,
    });
  }
  return [...VARIABLES, ...extra];
}

export function seriesFor(ctx: Ctx, key: string, dates: string[]): (number | null)[] {
  const v = allVariables(ctx).find((x) => x.key === key);
  if (!v) return dates.map(() => null);
  const byDate = new Map(ctx.days.map((d) => [d.date, d]));
  return dates.map((date) => {
    const d = byDate.get(date);
    if (d) return v.get(d);
    // custom metrics and habits can exist on dates without an entry
    if (key.startsWith("metric.") || key.startsWith("habits.")) return v.get({ date } as DayRecord);
    return null;
  });
}
