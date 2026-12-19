/**
 * Per-system informational status. Every status carries a `basis` sentence describing exactly how it was computed.
 * There is deliberately no overall life score.
 */
import type { Ctx } from "./context";
import type { SystemKey, SystemStatus } from "@/lib/systems";
import { lastDays, avgOf } from "./window";
import { addDays, startOfMonth, diffDays, resolveRange } from "@/lib/dates";
import { flowTotals } from "@/lib/finance";
import { summarizeBusiness } from "@/lib/business";
import { habitConsistency } from "@/lib/habits";
import { goalStatus } from "./goals";
import { fmtHours, fmtNum, fmtPct } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export interface SystemState {
  key: SystemKey;
  status: SystemStatus;
  headline: string;
  basis: string;
  metrics: { label: string; value: string }[];
}

export function systemStates(ctx: Ctx): SystemState[] {
  const t = ctx.settings.targets;
  const th = ctx.settings.analytics.thresholds;
  const cur = ctx.profile.currency;
  const L7 = lastDays(ctx.days, ctx.today, 7);
  const P7 = lastDays(ctx.days, ctx.today, 7, 7);
  const out: SystemState[] = [];

  // HEALTH — sleep duration vs target
  {
    const a = avgOf(L7, (d) => d.sleep?.durationMin);
    const p = avgOf(P7, (d) => d.sleep?.durationMin);
    let status: SystemStatus;
    if (a.n < 3) status = "insufficient";
    else if (t.sleepHours == null) status = "no_target";
    else if (a.value! >= t.sleepHours * 60 - 15) status = "on_track";
    else if (p.value != null && a.value! - p.value >= 15) status = "improving";
    else if (a.value! < t.sleepHours * 60 - 45) status = "attention";
    else status = "stable";
    out.push({
      key: "health", status, headline: a.value != null ? fmtHours(a.value) : "—",
      basis: `7-day average sleep (${a.n} nights recorded) compared with your target${t.sleepHours ? ` of ${t.sleepHours}h` : " (not set)"}; "improving" = ≥15 min above the previous 7 days.`,
      metrics: [{ label: "Avg sleep 7D", value: fmtHours(a.value) }, { label: "Prev 7D", value: fmtHours(p.value) }],
    });
  }
  // RECOVERY
  {
    const a = avgOf(L7, (d) => d.sleep?.recovery);
    const p = avgOf(P7, (d) => d.sleep?.recovery);
    let status: SystemStatus = "stable";
    if (a.n < 3 || p.n < 3) status = "insufficient";
    else if (a.value! - p.value! >= 0.7) status = "improving";
    else if (p.value! - a.value! >= 1) status = "attention";
    out.push({
      key: "recovery", status, headline: a.value != null ? `${fmtNum(a.value)}/10` : "—",
      basis: "Self-rated recovery: 7-day mean vs previous 7 days. ≥0.7 higher = improving; ≥1.0 lower = needs attention.",
      metrics: [{ label: "Recovery 7D", value: fmtNum(a.value) }, { label: "Prev 7D", value: fmtNum(p.value) }],
    });
  }
  // FITNESS — active days in last 14 vs weekly target
  {
    const L14 = lastDays(ctx.days, ctx.today, 14);
    const rec = L14.filter((d) => d.activity?.active != null);
    const act = rec.filter((d) => d.activity?.active).length;
    let status: SystemStatus;
    if (rec.length < 5) status = "insufficient";
    else if (t.activeDaysPerWeek == null) status = "no_target";
    else if (act / 2 >= t.activeDaysPerWeek) status = "on_track";
    else if (act / 2 >= t.activeDaysPerWeek - 1) status = "stable";
    else status = "attention";
    out.push({
      key: "fitness", status, headline: `${act} active / 14D`,
      basis: `Active days in the last 14 days (${rec.length} days recorded), halved for a weekly rate, vs your target${t.activeDaysPerWeek != null ? ` of ${t.activeDaysPerWeek}/week` : " (not set)"}. Rest days are expected.`,
      metrics: [{ label: "Active days 14D", value: String(act) }, { label: "Recorded", value: String(rec.length) }],
    });
  }
  // FINANCE — savings month-to-date vs prorated monthly target
  {
    const ms = startOfMonth(ctx.today);
    const f = flowTotals(ctx.txs, { start: ms, end: ctx.today }, "personal");
    const elapsed = diffDays(ctx.today, ms) + 1;
    let status: SystemStatus;
    if (!ctx.txs.length) status = "insufficient";
    else if (t.monthlySavingsCents == null) status = f.cashFlowCents >= 0 ? "stable" : "attention";
    else {
      const prorated = (t.monthlySavingsCents * elapsed) / 30;
      status = f.savingsCents >= prorated ? "on_track" : f.savingsCents >= prorated * 0.6 ? "stable" : "attention";
    }
    out.push({
      key: "finance", status, headline: formatMoney(f.cashFlowCents, cur, { compact: true, sign: true }),
      basis: t.monthlySavingsCents != null
        ? `Savings contributions this month vs your monthly target prorated to day ${elapsed} (≥100% on track, ≥60% stable).`
        : "No savings target set: status reflects whether month-to-date personal cash flow is positive.",
      metrics: [{ label: "Cash flow MTD", value: formatMoney(f.cashFlowCents, cur) }, { label: "Saved MTD", value: formatMoney(f.savingsCents, cur) }],
    });
  }
  // BUSINESS — operating profit last 30 vs previous 30
  {
    const r = resolveRange("30d", ctx.today);
    const prev = { start: addDays(r.start, -30), end: addDays(r.start, -1) };
    const a = summarizeBusiness(ctx.txs, ctx.bizStats, r);
    const b = summarizeBusiness(ctx.txs, ctx.bizStats, prev);
    const any = ctx.txs.some((x) => x.scope === "business");
    let status: SystemStatus = "stable";
    if (!any) status = ctx.businesses.length ? "insufficient" : "no_target";
    else if (a.operatingProfitCents > b.operatingProfitCents + Math.abs(b.operatingProfitCents) * 0.1 && a.operatingProfitCents > 0) status = "improving";
    else if (a.operatingProfitCents < 0 && a.operatingProfitCents < b.operatingProfitCents) status = "attention";
    else if (a.operatingProfitCents > 0) status = "on_track";
    out.push({
      key: "business", status, headline: formatMoney(a.operatingProfitCents, cur, { compact: true, sign: true }),
      basis: "Operating profit (net revenue − all business expenses) for the last 30 days vs the 30 days before.",
      metrics: [{ label: "Revenue 30D", value: formatMoney(a.revenueCents, cur) }, { label: "Op. profit 30D", value: formatMoney(a.operatingProfitCents, cur) }],
    });
  }
  // PRODUCTIVITY — focus vs target
  {
    const a = avgOf(L7, (d) => d.productivity?.focusMin);
    let status: SystemStatus;
    if (a.n < 3) status = "insufficient";
    else if (t.focusMinPerDay == null) status = "no_target";
    else if (a.value! >= t.focusMinPerDay) status = "on_track";
    else if (a.value! >= t.focusMinPerDay * 0.75) status = "stable";
    else status = "attention";
    out.push({
      key: "productivity", status, headline: fmtHours(a.value),
      basis: `Average focused work over recorded days in the last 7 (${a.n}) vs your daily target${t.focusMinPerDay != null ? ` of ${fmtHours(t.focusMinPerDay)}` : " (not set)"}.`,
      metrics: [{ label: "Focus 7D avg", value: fmtHours(a.value) }],
    });
  }
  // LEARNING — weekly hours vs target
  {
    const rec = L7.filter((d) => d.productivity?.learningHours != null);
    const hrs = rec.reduce((s, d) => s + (d.productivity!.learningHours ?? 0), 0);
    let status: SystemStatus;
    if (rec.length < 3) status = "insufficient";
    else if (t.learningHoursPerWeek == null) status = "no_target";
    else status = hrs >= t.learningHoursPerWeek ? "on_track" : hrs >= t.learningHoursPerWeek * 0.7 ? "stable" : "attention";
    out.push({
      key: "learning", status, headline: `${fmtNum(hrs)}h / 7D`,
      basis: `Recorded learning hours over the last 7 days vs weekly target${t.learningHoursPerWeek != null ? ` (${t.learningHoursPerWeek}h)` : " (not set)"}. Unrecorded days count as unknown, not zero.`,
      metrics: [{ label: "Learning 7D", value: `${fmtNum(hrs)}h` }],
    });
  }
  // SOCIAL
  {
    const rec = L7.filter((d) => d.social?.socialMin != null);
    const mins = rec.reduce((s, d) => s + (d.social!.socialMin ?? 0), 0);
    let status: SystemStatus;
    if (rec.length < 3) status = "insufficient";
    else if (t.socialMinPerWeek == null) status = "no_target";
    else status = mins >= t.socialMinPerWeek ? "on_track" : mins >= t.socialMinPerWeek * 0.6 ? "stable" : "attention";
    out.push({
      key: "social", status, headline: fmtHours(mins),
      basis: "Recorded social time over the last 7 days vs your weekly target. This reflects time, not popularity or worth.",
      metrics: [{ label: "Social 7D", value: fmtHours(mins) }],
    });
  }
  // MIND — no target; stress level & mood trend
  {
    const s = avgOf(L7, (d) => d.wellbeing?.stress);
    const m = avgOf(L7, (d) => d.wellbeing?.mood);
    const pm = avgOf(P7, (d) => d.wellbeing?.mood);
    let status: SystemStatus = "stable";
    if (s.n < 3 && m.n < 3) status = "insufficient";
    else if (s.value != null && s.value >= th.stressHigh) status = "attention";
    else if (m.value != null && pm.value != null && m.value - pm.value >= 0.7) status = "improving";
    out.push({
      key: "mind", status, headline: m.value != null ? `Mood ${fmtNum(m.value)}` : "—",
      basis: `Personal observations only, not a clinical measure. Needs attention when 7-day mean stress ≥ ${th.stressHigh}; improving when 7-day mood is ≥0.7 above the previous week.`,
      metrics: [{ label: "Mood 7D", value: fmtNum(m.value) }, { label: "Stress 7D", value: fmtNum(s.value) }],
    });
  }
  // HABITS — 30d consistency
  {
    const r = resolveRange("30d", ctx.today);
    const pr = { start: addDays(r.start, -30), end: addDays(r.start, -1) };
    const rates = ctx.habits.map((h) => habitConsistency(h, ctx.habitRecords, r).rate).filter((x): x is number => x != null);
    const prevRates = ctx.habits.map((h) => habitConsistency(h, ctx.habitRecords, pr).rate).filter((x): x is number => x != null);
    const avg = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null;
    const pavg = prevRates.length ? prevRates.reduce((a, b) => a + b, 0) / prevRates.length : null;
    let status: SystemStatus;
    if (!ctx.habits.length) status = "no_target";
    else if (avg == null) status = "insufficient";
    else if (pavg != null && avg - pavg >= 0.1) status = "improving";
    else if (avg >= 0.8) status = "on_track";
    else if (avg < th.habitConsistencyLow) status = "attention";
    else status = "stable";
    out.push({
      key: "habits", status, headline: fmtPct(avg),
      basis: `Mean 30-day consistency across ${ctx.habits.length} habits ((done + ½ partial) ÷ recorded applicable days). ≥80% on track; +10 pts vs prior 30 days improving.`,
      metrics: [{ label: "Consistency 30D", value: fmtPct(avg) }, { label: "Prior 30D", value: fmtPct(pavg) }],
    });
  }
  // ENVIRONMENT — habits/metrics tagged environment
  {
    const envHabits = ctx.habits.filter((h) => h.category === "environment");
    const r = resolveRange("30d", ctx.today);
    const rates = envHabits.map((h) => habitConsistency(h, ctx.habitRecords, r).rate).filter((x): x is number => x != null);
    const avg = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null;
    out.push({
      key: "environment", status: !envHabits.length ? "no_target" : avg == null ? "insufficient" : avg >= 0.7 ? "on_track" : "stable",
      headline: envHabits.length ? fmtPct(avg) : "—",
      basis: "Consistency of habits in the Environment category (e.g. time outside, workspace setup) over 30 days.",
      metrics: [{ label: "Env. habits", value: String(envHabits.length) }],
    });
  }
  // GOALS
  {
    const active = ctx.goals.filter((g) => g.status === "active");
    const st = active.map((g) => goalStatus(g, ctx));
    const risk = st.filter((s) => s.atRisk).length;
    out.push({
      key: "goals", status: !active.length ? "no_target" : risk ? "attention" : "on_track",
      headline: `${active.length} active`,
      basis: "Needs attention when any active goal's straight-line forecast lands after its deadline, or the deadline has passed.",
      metrics: [{ label: "Active", value: String(active.length) }, { label: "At risk", value: String(risk) }],
    });
  }
  return out;
}

