/**
 * Goal progress and completion forecasting.
 * Forecasts use a straight-line extrapolation of the observed average rate since the start date. They are only
 * produced when at least 14 days have elapsed and progress has moved; otherwise "insufficient information".
 */
import type { Ctx, GoalCtx } from "./context";
import { addDays, diffDays, type ISODate } from "@/lib/dates";
import { clamp } from "@/lib/format";

export interface GoalStatus {
  current: number | null;
  progress: number | null; // 0..1
  forecastDate: ISODate | null;
  forecastNote: string;
  atRisk: boolean;
  ratePerDay: number | null;
  lastProgressDate: ISODate | null;
  history: { date: string; value: number }[];
}

export function goalCurrent(g: GoalCtx, ctx: Ctx): { value: number | null; history: { date: string; value: number }[] } {
  const since = (d: string) => d >= g.startDate && d <= ctx.today;
  switch (g.measurement) {
    case "savings_total": {
      let acc = g.baseline ?? 0;
      const hist: { date: string; value: number }[] = [];
      for (const t of ctx.txs) {
        if (!since(t.date)) continue;
        if (t.type === "savings") acc += t.amountCents / 100;
        else continue;
        if (hist.length && hist[hist.length - 1].date === t.date) hist[hist.length - 1].value = acc;
        else hist.push({ date: t.date, value: acc });
      }
      return { value: acc, history: hist };
    }
    case "account": {
      const id = Number(g.sourceRef);
      const bs = ctx.balances.filter((b) => b.accountId === id && b.date <= ctx.today);
      return { value: bs.length ? bs[bs.length - 1].balanceCents / 100 : null, history: bs.map((b) => ({ date: b.date, value: b.balanceCents / 100 })) };
    }
    case "habit_done": {
      const id = Number(g.sourceRef);
      let acc = g.baseline ?? 0;
      const hist: { date: string; value: number }[] = [];
      for (const r of ctx.habitRecords) {
        if (r.habitId !== id || !since(r.date) || r.status !== "done") continue;
        acc += 1;
        hist.push({ date: r.date, value: acc });
      }
      return { value: acc, history: hist };
    }
    case "metric_sum": {
      const m = ctx.metrics.find((x) => x.key === g.sourceRef);
      if (!m) return { value: null, history: [] };
      let acc = g.baseline ?? 0;
      const hist: { date: string; value: number }[] = [];
      for (const o of ctx.observations) {
        if (o.metricId !== m.id || !since(o.date)) continue;
        acc += o.value;
        hist.push({ date: o.date, value: acc });
      }
      return { value: acc, history: hist };
    }
    default: {
      const p = g.progress.filter((x) => x.date <= ctx.today);
      return { value: p.length ? p[p.length - 1].value : g.baseline, history: p.map((x) => ({ date: x.date, value: x.value })) };
    }
  }
}

export function goalStatus(g: GoalCtx, ctx: Ctx): GoalStatus {
  const { value, history } = goalCurrent(g, ctx);
  const base = g.baseline ?? 0;
  let progress: number | null = null;
  if (value != null && g.target != null && g.target !== base) progress = clamp((value - base) / (g.target - base), 0, 1);
  if (g.target == null) {
    const ms = g.milestones;
    if (ms.length) progress = ms.filter((m) => m.completedAt).length / ms.length;
  }
  const elapsed = diffDays(ctx.today, g.startDate);
  let forecastDate: ISODate | null = null;
  let note = "";
  let rate: number | null = null;
  if (progress === 1 || g.status === "completed") {
    note = "Target reached.";
  } else if (value == null || g.target == null) {
    note = "No numeric target or current value — forecast not available.";
  } else if (elapsed < 14) {
    note = `Only ${Math.max(0, elapsed)} days of history. At least 14 days are needed before extrapolating.`;
  } else if (history.length < 3) {
    note = "Fewer than 3 progress observations — not enough to extrapolate.";
  } else {
    rate = (value - base) / elapsed;
    const remaining = g.target - value;
    if (rate === 0 || Math.sign(rate) !== Math.sign(remaining)) {
      note = "Progress is not currently moving toward the target, so no completion date can be projected.";
    } else {
      const days = Math.ceil(remaining / rate);
      forecastDate = addDays(ctx.today, days);
      note = `Assumes the average rate since ${g.startDate} (${rate.toFixed(2)} ${g.unit ?? "units"}/day) continues unchanged. Real progress is rarely linear.`;
    }
  }
  const atRisk = !!(g.deadline && g.status === "active" && progress !== 1 && ((forecastDate && forecastDate > g.deadline) || (g.deadline < ctx.today)));
  return {
    current: value, progress, forecastDate, forecastNote: note, atRisk, ratePerDay: rate,
    lastProgressDate: history.length ? history[history.length - 1].date : null, history,
  };
}
