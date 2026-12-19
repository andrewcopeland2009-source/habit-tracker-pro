/** Builds the data the Life Core 3D visualization renders. Intensity reflects how much is recorded, never personal worth. */
import type { Ctx } from "./context";
import { SYSTEMS, SYSTEM_LINKS, type SystemKey } from "@/lib/systems";
import { systemStates } from "./status";
import { scanCorrelations } from "./correlations";
import { VAR_BY_KEY } from "./variables";
import { diffDays } from "@/lib/dates";

export interface CoreSystem {
  key: SystemKey; label: string; code: string; color: string; route: string;
  status: string; headline: string; basis: string; metrics: { label: string; value: string }[];
  recordDates: string[]; lastUpdated: string | null; activeGoals: number; goalNames: string[];
}
export interface CoreDaily {
  d: string; sleepH: number | null; energy: number | null; mood: number | null; stress: number | null; focus: number | null;
  screen: number | null; learnH: number | null; bizH: number | null; socialMin: number | null; active: number | null; habitRate: number | null;
}
export interface CoreData {
  today: string;
  systems: CoreSystem[];
  links: { a: SystemKey; b: SystemKey; kind: "structural" | "correlation"; label?: string; r?: number }[];
  daily: CoreDaily[];
  firstDate: string | null;
}

export function buildCoreData(ctx: Ctx): CoreData {
  const dates: Record<SystemKey, Set<string>> = Object.fromEntries(SYSTEMS.map((s) => [s.key, new Set<string>()])) as any;
  const add = (k: SystemKey, d: string) => dates[k].add(d);
  for (const d of ctx.days) {
    if (d.sleep) { add("health", d.date); if (d.sleep.recovery != null || d.sleep.morningEnergy != null) add("recovery", d.date); }
    if (d.activity) { add("fitness", d.date); if (d.activity.regularMeals) add("health", d.date); }
    if (d.productivity) {
      add("productivity", d.date);
      if (d.productivity.learningHours != null && d.productivity.learningHours > 0) add("learning", d.date);
      if (d.productivity.businessHours != null && d.productivity.businessHours > 0) add("business", d.date);
    }
    if (d.wellbeing || d.journal) add("mind", d.date);
    if (d.social) add("social", d.date);
  }
  for (const t of ctx.txs) add(t.scope === "business" ? "business" : "finance", t.date);
  for (const b of ctx.balances) add("finance", b.date);
  for (const b of ctx.bizStats) add("business", b.date);
  const habitCat = new Map(ctx.habits.map((h) => [h.id, h.category]));
  for (const r of ctx.habitRecords) {
    add("habits", r.date);
    const cat = habitCat.get(r.habitId);
    if (cat === "environment") add("environment", r.date);
    if (cat === "learning" && r.status !== "missed") add("learning", r.date);
  }
  for (const o of ctx.observations) {
    const m = ctx.metrics.find((x) => x.id === o.metricId);
    if (m && m.category in dates) add(m.category as SystemKey, o.date);
  }
  for (const g of ctx.goals) {
    for (const p of g.progress) add("goals", p.date);
    for (const m of g.milestones) if (m.completedAt) add("goals", m.completedAt.slice(0, 10));
  }

  const states = new Map(systemStates(ctx).map((s) => [s.key, s]));
  const systems: CoreSystem[] = SYSTEMS.map((s) => {
    const rd = [...dates[s.key]].filter((d) => d <= ctx.today).sort();
    const st = states.get(s.key)!;
    const goals = ctx.goals.filter((g) => g.status === "active" && (g.category === s.key || (s.key === "goals")));
    return {
      key: s.key, label: s.label, code: s.code, color: s.color, route: s.route,
      status: st.status, headline: st.headline, basis: st.basis, metrics: st.metrics,
      recordDates: rd, lastUpdated: rd.at(-1) ?? null, activeGoals: goals.length, goalNames: goals.map((g) => g.name),
    };
  });

  const links: CoreData["links"] = SYSTEM_LINKS.map(([a, b]) => ({ a, b, kind: "structural" as const }));
  for (const c of scanCorrelations(ctx)) {
    if (!c.notable || c.spearman == null) continue;
    const a = VAR_BY_KEY[c.x]?.system;
    const b = VAR_BY_KEY[c.y]?.system ?? (c.y.startsWith("habits") ? "habits" : undefined);
    if (a && b && a !== b) links.push({ a, b: b as SystemKey, kind: "correlation", label: `${c.xLabel} ↔ ${c.yLabel}`, r: c.spearman });
  }

  const habitDaily = new Map<string, { d: number; n: number }>();
  for (const r of ctx.habitRecords) {
    if (r.status === "na") continue;
    const e = habitDaily.get(r.date) ?? { d: 0, n: 0 };
    e.n++; e.d += r.status === "done" ? 1 : r.status === "partial" ? 0.5 : 0;
    habitDaily.set(r.date, e);
  }
  const daily: CoreDaily[] = ctx.days.map((d) => {
    const h = habitDaily.get(d.date);
    return {
      d: d.date,
      sleepH: d.sleep?.durationMin != null ? d.sleep.durationMin / 60 : null,
      energy: d.sleep?.morningEnergy ?? null, mood: d.wellbeing?.mood ?? null, stress: d.wellbeing?.stress ?? null,
      focus: d.productivity?.focusMin ?? null, screen: d.productivity?.screenMin ?? null, learnH: d.productivity?.learningHours ?? null,
      bizH: d.productivity?.businessHours ?? null, socialMin: d.social?.socialMin ?? null,
      active: d.activity?.active == null ? null : d.activity.active ? 1 : 0, habitRate: h && h.n ? h.d / h.n : null,
    };
  });
  const all = systems.flatMap((s) => s.recordDates).sort();
  return { today: ctx.today, systems, links, daily, firstDate: all[0] ?? null };
}

export function recentlyUpdated(core: CoreData, days = 1) {
  return core.systems.filter((s) => s.lastUpdated && diffDays(core.today, s.lastUpdated) < days).map((s) => s.key);
}
