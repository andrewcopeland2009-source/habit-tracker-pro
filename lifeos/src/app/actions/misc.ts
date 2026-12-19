"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import * as s from "@/db/schema";
import { guarded } from "@/server/auth";
import { isoDate, metricSchema } from "@/lib/validation";
import { addEvent, getToday } from "@/server/repo";
import { buildCtx } from "@/server/context";
import { syncDiagnostics } from "@/server/diagnostics-sync";
import { buildReport } from "@/analytics/reports";
import { run, fdObj } from "./util";
import { mergeSettings } from "@/lib/settings";
import { safeJson } from "@/lib/format";

const blank = (v: unknown) => (v === "" || v === undefined ? null : v);

/* Diagnostics */
export async function setDiagnosticStateAction(id: number, state: "open" | "acknowledged" | "dismissed" | "snoozed" | "resolved", snoozeDays = 7) {
  return run(async () => {
    const c = await guarded();
    const today = getToday(c);
    const until = state === "snoozed" ? new Date(Date.parse(today) + snoozeDays * 86400000).toISOString().slice(0, 10) : null;
    c.db.update(s.diagnostics).set({ state, snoozedUntil: until }).where(eq(s.diagnostics.id, id)).run();
  });
}
export async function rerunDiagnosticsAction() {
  return run(async () => { const c = await guarded(); syncDiagnostics(c, buildCtx(c)); }, "Diagnostics refreshed.");
}

/* Experiments */
const SAFE_BLOCKLIST = /(fast(ing)?\b|starv|no sleep|sleep deprivation|all[- ]nighter|purg|diet pill|laxative|vape|nicotine|alcohol|drug|weed|cannabis|steroid|extreme|ice bath for hours|train through pain)/i;
export async function upsertExperimentAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = z.object({
      id: z.coerce.number().int().optional(), name: z.string().trim().min(1).max(100), hypothesis: z.string().trim().min(1).max(1000),
      startDate: isoDate, endDate: isoDate, baselineDays: z.coerce.number().int().min(3).max(90),
      variables: z.array(z.string()).min(1, "Choose at least one variable to observe."), targetBehavior: z.string().trim().min(1).max(500),
      notes: z.preprocess(blank, z.string().max(4000).nullable()), results: z.preprocess(blank, z.string().max(4000).nullable()),
      limitations: z.preprocess(blank, z.string().max(2000).nullable()), status: z.enum(["planned", "active", "completed", "abandoned"]),
    }).refine((x) => x.endDate >= x.startDate, { message: "End date must be on or after the start date", path: ["endDate"] }).parse(fdObj(fd));
    if (SAFE_BLOCKLIST.test(`${v.name} ${v.hypothesis} ${v.targetBehavior}`)) {
      throw new Error("LIFE//OS only supports low-risk routine experiments. Experiments involving restricted eating, sleep deprivation, substances or extreme exercise are not supported — please talk with a trusted adult or a professional about changes like these.");
    }
    const row = { ...v, variables: JSON.stringify(v.variables) };
    delete (row as any).id;
    if (v.id) c.db.update(s.experiments).set(row).where(eq(s.experiments.id, v.id)).run();
    else {
      c.db.insert(s.experiments).values(row).run();
      addEvent(c, v.startDate, "experiment", `Experiment started: ${v.name}`, v.hypothesis, "/lab?tab=experiments");
    }
  }, "Experiment saved.");
}
export async function deleteExperimentAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.experiments).where(eq(s.experiments.id, id)).run(); });
}

/* Scenarios */
export async function saveScenarioAction(name: string, params: unknown, baseline: unknown, id?: number) {
  return run(async () => {
    const c = await guarded();
    const n = z.string().trim().min(1).max(80).parse(name);
    const p = JSON.stringify(params), b = JSON.stringify(baseline);
    if (p.length > 20000) throw new Error("Scenario too large.");
    if (id) c.db.update(s.scenarios).set({ name: n, params: p, updatedAt: new Date().toISOString() }).where(eq(s.scenarios.id, id)).run();
    else c.db.insert(s.scenarios).values({ name: n, params: p, baseline: b }).run();
  }, "Scenario saved. Your actual records were not changed.");
}
export async function deleteScenarioAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.scenarios).where(eq(s.scenarios.id, id)).run(); });
}
/** Explicit adoption: copies chosen scenario values into targets. Never edits historical records. */
export async function adoptScenarioAction(targets: { monthlySavingsCents?: number; screenMinPerDay?: number; bedtime?: string; wakeTime?: string; learningHoursPerWeek?: number }) {
  return run(async () => {
    const c = await guarded();
    const row = c.db.select().from(s.settings).where(eq(s.settings.key, "app")).get();
    const cur = mergeSettings(safeJson(row?.value, {}));
    const next = mergeSettings({ ...cur, targets: { ...cur.targets, ...targets } });
    const value = JSON.stringify(next);
    c.db.insert(s.settings).values({ key: "app", value }).onConflictDoUpdate({ target: s.settings.key, set: { value } }).run();
    addEvent(c, getToday(c), "target", "Targets adopted from Optimization Lab", Object.entries(targets).map(([k, v]) => `${k}: ${v}`).join(", "), "/settings?tab=targets");
  }, "Targets updated from scenario.");
}

/* Events */
export async function upsertEventAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = z.object({ id: z.coerce.number().int().optional(), date: isoDate, category: z.string().min(1).max(30), title: z.string().trim().min(1).max(160), detail: z.preprocess(blank, z.string().max(2000).nullable()) }).parse(fdObj(fd));
    if (v.id) c.db.update(s.historicalEvents).set({ date: v.date, category: v.category, title: v.title, detail: v.detail }).where(eq(s.historicalEvents.id, v.id)).run();
    else c.db.insert(s.historicalEvents).values({ date: v.date, category: v.category, title: v.title, detail: v.detail, auto: false }).run();
  }, "Event saved.");
}
export async function deleteEventAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.historicalEvents).where(eq(s.historicalEvents.id, id)).run(); });
}

/* Exercise */
export async function saveSessionAction(payload: unknown) {
  return run(async () => {
    const c = await guarded();
    const v = z.object({
      id: z.number().int().optional(), date: isoDate, title: z.string().max(80).nullable(), durationMin: z.number().int().min(0).max(1440).nullable(),
      exertion: z.number().int().min(1).max(10).nullable(), recoveryFeedback: z.string().max(300).nullable(), notes: z.string().max(2000).nullable(), milestone: z.string().max(200).nullable(),
      sets: z.array(z.object({ exerciseId: z.number().int(), reps: z.number().int().min(0).max(10000).nullable(), resistance: z.number().min(0).max(10000).nullable(), durationSec: z.number().int().min(0).max(86400).nullable(), restSec: z.number().int().min(0).max(3600).nullable() })).max(200),
    }).parse(payload);
    c.sqlite.transaction(() => {
      const row = { date: v.date, title: v.title, durationMin: v.durationMin, exertion: v.exertion, recoveryFeedback: v.recoveryFeedback, notes: v.notes, milestone: v.milestone };
      let id = v.id;
      if (id) { c.db.update(s.exerciseSessions).set(row).where(eq(s.exerciseSessions.id, id)).run(); c.db.delete(s.exerciseSets).where(eq(s.exerciseSets.sessionId, id)).run(); }
      else id = c.db.insert(s.exerciseSessions).values(row).returning({ id: s.exerciseSessions.id }).get().id;
      v.sets.forEach((st, i) => c.db.insert(s.exerciseSets).values({ sessionId: id!, setIndex: i, ...st }).run());
      if (v.milestone) addEvent(c, v.date, "milestone", `Personal milestone: ${v.milestone}`, null, "/performance");
    })();
  }, "Session saved.");
}
export async function deleteSessionAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.exerciseSessions).where(eq(s.exerciseSessions.id, id)).run(); });
}
export async function upsertExerciseAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = z.object({ id: z.coerce.number().int().optional(), name: z.string().trim().min(1).max(60), category: z.string().max(30), unit: z.string().min(1).max(10) }).parse(fdObj(fd));
    if (v.id) c.db.update(s.exerciseLibrary).set(v).where(eq(s.exerciseLibrary.id, v.id)).run();
    else c.db.insert(s.exerciseLibrary).values(v).run();
  }, "Exercise saved.");
}
export async function archiveExerciseAction(id: number, archived: boolean) {
  return run(async () => { const c = await guarded(); c.db.update(s.exerciseLibrary).set({ archived }).where(eq(s.exerciseLibrary.id, id)).run(); });
}

/* Custom metrics */
export async function upsertMetricAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = metricSchema.parse(fdObj(fd));
    const key = v.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "metric";
    const { id, ...row } = v;
    if (id) c.db.update(s.customMetrics).set(row).where(eq(s.customMetrics.id, id)).run();
    else {
      let k = key, i = 2;
      while (c.db.select().from(s.customMetrics).where(eq(s.customMetrics.key, k)).get()) k = `${key}_${i++}`;
      c.db.insert(s.customMetrics).values({ ...row, key: k }).run();
    }
  }, "Metric saved.");
}
export async function archiveMetricAction(id: number, archived: boolean) {
  return run(async () => { const c = await guarded(); c.db.update(s.customMetrics).set({ archived }).where(eq(s.customMetrics.id, id)).run(); });
}
export async function recordMetricAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = z.object({ metricId: z.coerce.number().int(), date: isoDate, value: z.coerce.number() }).parse(fdObj(fd));
    const m = c.db.select().from(s.customMetrics).where(eq(s.customMetrics.id, v.metricId)).get();
    if (!m) throw new Error("Metric not found.");
    if ((m.min != null && v.value < m.min) || (m.max != null && v.value > m.max)) throw new Error(`Value must be between ${m.min ?? "−∞"} and ${m.max ?? "∞"}.`);
    c.db.insert(s.metricObservations).values(v).onConflictDoUpdate({ target: [s.metricObservations.metricId, s.metricObservations.date], set: { value: v.value } }).run();
  }, "Observation recorded.");
}

/* Benchmarks: user-imported datasets */
export async function importBenchmarkAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = z.object({
      organization: z.string().trim().min(2).max(120), title: z.string().trim().min(2).max(200), url: z.string().url(),
      publicationDate: z.preprocess(blank, z.string().max(20).nullable()), datasetYear: z.preprocess(blank, z.string().max(20).nullable()),
      category: z.string().min(1).max(40), metricKey: z.string().min(1).max(60), label: z.string().min(1).max(120), definition: z.string().min(5).max(1000),
      unit: z.string().min(1).max(20), demographic: z.preprocess(blank, z.string().max(200).nullable()), region: z.preprocess(blank, z.string().max(120).nullable()),
      sampleInfo: z.preprocess(blank, z.string().max(300).nullable()), median: z.preprocess(blank, z.coerce.number().nullable()),
      distribution: z.preprocess(blank, z.string().max(4000).nullable()), limitations: z.string().min(5).max(2000),
    }).parse(fdObj(fd));
    let dist: { p: number; value: number }[] | null = null;
    if (v.distribution) {
      // "p10:4.2, p25:5.1, p50:6.0, ..." — percentiles must be increasing and include at least 5 points.
      dist = v.distribution.split(",").map((x) => { const m = /p?(\d{1,2}(?:\.\d+)?)\s*[:=]\s*(-?[\d.]+)/i.exec(x.trim()); if (!m) throw new Error(`Could not read percentile "${x.trim()}".`); return { p: Number(m[1]), value: Number(m[2]) }; }).sort((a, b) => a.p - b.p);
      if (dist.length < 5) throw new Error("A distribution needs at least 5 percentile points to support percentile placement.");
      for (let i = 1; i < dist.length; i++) if (dist[i].value < dist[i - 1].value) throw new Error("Percentile values must not decrease.");
    }
    c.sqlite.transaction(() => {
      const sid = c.db.insert(s.benchmarkSources).values({ organization: v.organization, title: v.title, url: v.url, publicationDate: v.publicationDate, datasetYear: v.datasetYear, verification: "user_imported" }).returning({ id: s.benchmarkSources.id }).get().id;
      c.db.insert(s.benchmarks).values({ sourceId: sid, kind: "custom", category: v.category, metricKey: v.metricKey, label: v.label, definition: v.definition, unit: v.unit, demographic: v.demographic, region: v.region, sampleInfo: v.sampleInfo, median: v.median, distribution: dist ? JSON.stringify(dist) : null, limitations: v.limitations }).run();
    })();
  }, "Benchmark dataset imported.");
}
export async function deleteBenchmarkAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.benchmarks).where(eq(s.benchmarks.id, id)).run(); });
}

/* Reports */
export async function saveReportSnapshotAction(kind: "weekly" | "monthly", anchor: string) {
  return run(async () => {
    const c = await guarded();
    const r = buildReport(buildCtx(c), kind, anchor);
    c.db.insert(s.reportSnapshots).values({ kind, periodStart: r.period.start, periodEnd: r.period.end, payload: JSON.stringify(r) }).run();
  }, "Report snapshot saved.");
}
export async function deleteReportSnapshotAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.reportSnapshots).where(eq(s.reportSnapshots.id, id)).run(); });
}
