/**
 * Exploratory correlation engine.
 * - Only same-day pairs where BOTH values were recorded are used (pairwise deletion). Missing values are never imputed.
 * - Requires `minObs` pairs (default 20). Meeting the threshold does not make a result reliable.
 * - Spearman (rank) is the default because ratings are ordinal; Pearson is reported alongside.
 * - Correlation never establishes causation.
 */
import type { Ctx } from "./context";
import { allVariables } from "./variables";
import { pairs, pearson, spearman, correlationCI } from "@/lib/stats";

export const CANDIDATE_PAIRS: [string, string][] = [
  ["sleep.duration", "sleep.morningEnergy"],
  ["sleep.duration", "mind.mood"],
  ["sleep.bedtime", "sleep.morningEnergy"],
  ["prod.screenMin", "prod.tasksCompleted"],
  ["mind.stress", "prod.screenMin"],
  ["prod.workHours", "mind.stress"],
  ["prod.workHours", "sleep.duration"],
  ["sleep.recovery", "act.enjoyment"],
  ["prod.usedTaskList", "prod.priorityRate"],
  ["social.socialMin", "mind.mood"],
  ["act.active", "mind.mood"],
  ["habits.completion", "mind.satisfaction"],
  ["prod.focusMin", "mind.satisfaction"],
  ["prod.learningHours", "prod.focusMin"],
];

export type Strength = "negligible" | "weak" | "moderate" | "strong";
export function strengthOf(r: number): Strength {
  const a = Math.abs(r);
  return a < 0.1 ? "negligible" : a < 0.3 ? "weak" : a < 0.5 ? "moderate" : "strong";
}

export interface CorrelationResult {
  x: string; y: string; xLabel: string; yLabel: string; xUnit: string; yUnit: string;
  n: number; spearman: number | null; pearson: number | null; ci: [number, number] | null;
  strength: Strength | null; notable: boolean; start: string | null; end: string | null;
  points: { x: number; y: number; date: string }[];
  sufficient: boolean;
  missingDropped: number;
}

export function correlate(ctx: Ctx, xKey: string, yKey: string, minObs = ctx.settings.analytics.minCorrelationObs): CorrelationResult | null {
  const vars = allVariables(ctx);
  const X = vars.find((v) => v.key === xKey);
  const Y = vars.find((v) => v.key === yKey);
  if (!X || !Y) return null;
  const dates = ctx.days.map((d) => d.date);
  const xs = ctx.days.map((d) => X.get(d));
  const ys = ctx.days.map((d) => Y.get(d));
  const pts: { x: number; y: number; date: string }[] = [];
  xs.forEach((x, i) => {
    const y = ys[i];
    if (x != null && y != null && Number.isFinite(x) && Number.isFinite(y)) pts.push({ x, y, date: dates[i] });
  });
  const p = pairs(xs, ys);
  const sufficient = p.length >= minObs;
  const rs = sufficient ? spearman(p) : null;
  const rp = sufficient ? pearson(p) : null;
  const ci = rs != null ? correlationCI(rs, p.length) : null;
  return {
    x: xKey, y: yKey, xLabel: X.label, yLabel: Y.label, xUnit: X.unit, yUnit: Y.unit,
    n: p.length, spearman: rs, pearson: rp, ci, strength: rs != null ? strengthOf(rs) : null,
    notable: rs != null && Math.abs(rs) >= 0.3 && !!ci && (ci[0] > 0 || ci[1] < 0),
    start: pts[0]?.date ?? null, end: pts.at(-1)?.date ?? null, points: pts, sufficient,
    missingDropped: ctx.days.length - p.length,
  };
}

export function scanCorrelations(ctx: Ctx) {
  return CANDIDATE_PAIRS.map(([a, b]) => correlate(ctx, a, b)).filter((r): r is CorrelationResult => !!r);
}
