/** Weekly & monthly reports generated from recorded data only. Every item links to where its numbers come from. */
import type { Ctx } from "./context";
import { sliceCtx } from "./context";
import { addDays, diffDays, endOfMonth, startOfMonth, startOfWeek, type DateRange } from "@/lib/dates";
import { mean, valid } from "@/lib/stats";
import { flowTotals, spendingByCategory } from "@/lib/finance";
import { summarizeBusiness } from "@/lib/business";
import { habitConsistency } from "@/lib/habits";
import { goalStatus } from "./goals";
import { runDiagnostics, SEVERITY_RANK } from "./diagnostics";
import { scanCorrelations } from "./correlations";
import { VARIABLES } from "./variables";
import { fmtHours, fmtNum, fmtPct } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { clockMean, formatClock, parseClock } from "@/lib/time";

export interface ReportItem { text: string; link?: string; tone?: "pos" | "neg" | "neutral" }
export interface ReportSection { title: string; items: ReportItem[] }
export interface Report { kind: "weekly" | "monthly"; period: DateRange; previous: DateRange; generatedFor: string; sections: ReportSection[]; completeness: number }

const KEY_VARS = ["sleep.duration", "sleep.morningEnergy", "sleep.recovery", "mind.mood", "mind.stress", "prod.focusMin", "prod.screenMin", "prod.learningHours", "social.socialMin", "prod.priorityRate"];

function fmtVar(key: string, v: number | null) {
  if (v == null) return "—";
  if (key === "sleep.duration") return fmtHours(v * 60);
  if (key.endsWith("Min")) return fmtHours(v);
  if (key === "prod.priorityRate") return fmtPct(v);
  if (key.endsWith("Hours")) return `${fmtNum(v)}h`;
  return fmtNum(v);
}

export function reportPeriod(kind: "weekly" | "monthly", anchor: string): { period: DateRange; previous: DateRange } {
  if (kind === "weekly") {
    const s = startOfWeek(anchor);
    return { period: { start: s, end: addDays(s, 6) }, previous: { start: addDays(s, -7), end: addDays(s, -1) } };
  }
  const s = startOfMonth(anchor);
  const ps = startOfMonth(addDays(s, -1));
  return { period: { start: s, end: endOfMonth(s) }, previous: { start: ps, end: endOfMonth(ps) } };
}

export function buildReport(full: Ctx, kind: "weekly" | "monthly", anchor: string): Report {
  const { period, previous } = reportPeriod(kind, anchor);
  const effEnd = period.end < full.today ? period.end : full.today;
  // Only information recorded up to the end of the period is used.
  const ctx = sliceCtx(full, effEnd);
  const cur = ctx.profile.currency;
  const inP = ctx.days.filter((d) => d.date >= period.start && d.date <= effEnd);
  const inPrev = ctx.days.filter((d) => d.date >= previous.start && d.date <= previous.end);
  const span = diffDays(effEnd, period.start) + 1;
  const sections: ReportSection[] = [];

  // Overview & completeness
  const sec = (f: (d: (typeof inP)[number]) => unknown) => inP.filter(f).length;
  const completeness = span > 0 ? inP.length / span : 0;
  sections.push({
    title: "Overview of recorded activity",
    items: [
      { text: `${inP.length} of ${span} days have a check-in (${fmtPct(completeness)}).`, link: "/timeline" },
      { text: `Sections recorded — sleep ${sec((d) => d.sleep)}, physical ${sec((d) => d.activity)}, work ${sec((d) => d.productivity)}, wellbeing ${sec((d) => d.wellbeing)}, reflection ${sec((d) => d.journal)}.` },
    ],
  });

  // Improvements & challenges: compare means vs previous period
  const imp: ReportItem[] = [], chal: ReportItem[] = [], neutral: ReportItem[] = [];
  for (const key of KEY_VARS) {
    const v = VARIABLES.find((x) => x.key === key)!;
    const a = inP.map(v.get), b = inPrev.map(v.get);
    if (valid(a).length < 3 || valid(b).length < 3) continue;
    const ma = mean(a)!, mb = mean(b)!;
    const rel = mb !== 0 ? (ma - mb) / Math.abs(mb) : null;
    if (rel == null || Math.abs(rel) < 0.08) continue;
    const text = `${v.label}: ${fmtVar(key, ma)} vs ${fmtVar(key, mb)} in the previous period (${valid(a).length} vs ${valid(b).length} days recorded).`;
    const link = v.system === "health" || v.system === "recovery" ? "/health" : v.system === "mind" ? "/wellbeing" : v.system === "social" ? "/social" : "/productivity";
    if (v.direction === "neutral") neutral.push({ text, link });
    else if ((ma > mb) === (v.direction === "up")) imp.push({ text, link, tone: "pos" });
    else chal.push({ text, link, tone: "neg" });
  }
  sections.push({ title: "Meaningful improvements", items: imp.length ? imp : [{ text: "No change of 8% or more in a positive direction with enough data in both periods." }] });
  sections.push({ title: "Challenges", items: chal.length ? chal : [{ text: "No change of 8% or more in a negative direction with enough data in both periods." }] });

  // Goals
  const goals = ctx.goals.filter((g) => g.status === "active" || g.status === "completed");
  sections.push({
    title: "Goal progress",
    items: goals.length ? goals.map((g) => {
      const s = goalStatus(g, ctx);
      return { text: `${g.name}: ${fmtPct(s.progress)}${s.atRisk ? " — deadline at risk" : ""}${s.forecastDate ? ` (straight-line forecast ${s.forecastDate})` : ""}.`, link: "/goals", tone: s.atRisk ? "neg" : "neutral" } as ReportItem;
    }) : [{ text: "No active goals." }],
  });

  // Finance
  const f = flowTotals(ctx.txs, { start: period.start, end: effEnd }, "personal");
  const fp = flowTotals(ctx.txs, previous, "personal");
  const cats = spendingByCategory(ctx.txs, { start: period.start, end: effEnd }, "personal").slice(0, 3);
  sections.push({
    title: "Financial summary",
    items: f.count ? [
      { text: `Income ${formatMoney(f.incomeCents, cur)}, net expenses ${formatMoney(f.netExpenseCents, cur)}, cash flow ${formatMoney(f.cashFlowCents, cur, { sign: true })} (previous: ${formatMoney(fp.cashFlowCents, cur, { sign: true })}).`, link: "/finance" },
      { text: `Savings contributions ${formatMoney(f.savingsCents, cur)}; savings rate ${fmtPct(f.savingsRate)}.`, link: "/finance" },
      ...(cats.length ? [{ text: `Largest spending categories: ${cats.map((c) => `${c.category} ${formatMoney(c.cents, cur)}`).join(", ")}.`, link: "/finance" }] : []),
    ] : [{ text: "No personal transactions recorded in this period." }],
  });

  // Business
  const bizItems: ReportItem[] = [];
  for (const b of ctx.businesses) {
    const s = summarizeBusiness(ctx.txs, ctx.bizStats.filter((x) => x.businessId === b.id), { start: period.start, end: effEnd }, b.id);
    const p = summarizeBusiness(ctx.txs, ctx.bizStats.filter((x) => x.businessId === b.id), previous, b.id);
    if (!s.hasRevenueData && s.operatingExpensesCents === 0) continue;
    bizItems.push({ text: `${b.name}: revenue ${formatMoney(s.revenueCents, cur)} (prev ${formatMoney(p.revenueCents, cur)}), operating profit ${formatMoney(s.operatingProfitCents, cur, { sign: true })} (prev ${formatMoney(p.operatingProfitCents, cur, { sign: true })}).`, link: `/business?b=${b.id}`, tone: s.operatingProfitCents >= 0 ? "pos" : "neg" });
  }
  sections.push({ title: "Business summary", items: bizItems.length ? bizItems : [{ text: "No business activity recorded in this period." }] });

  // Wellbeing & recovery
  const wb = (k: string) => { const v = VARIABLES.find((x) => x.key === k)!; return { a: mean(inP.map(v.get)), b: mean(inPrev.map(v.get)) }; };
  const sl = wb("sleep.duration"), mo = wb("mind.mood"), st = wb("mind.stress"), rc = wb("sleep.recovery");
  sections.push({
    title: "Wellbeing and recovery trends",
    items: [
      { text: `Average sleep ${fmtVar("sleep.duration", sl.a)} (prev ${fmtVar("sleep.duration", sl.b)}); recovery ${fmtNum(rc.a)} (prev ${fmtNum(rc.b)}).`, link: "/health" },
      { text: `Mood ${fmtNum(mo.a)} (prev ${fmtNum(mo.b)}); stress ${fmtNum(st.a)} (prev ${fmtNum(st.b)}). Self-ratings, not clinical measures.`, link: "/wellbeing" },
    ],
  });

  // Routine changes
  const bedA = clockMean(inP.map((d) => parseClock(d.sleep?.bedtime)).filter((x): x is number => x != null));
  const bedB = clockMean(inPrev.map((d) => parseClock(d.sleep?.bedtime)).filter((x): x is number => x != null));
  const routine: ReportItem[] = [];
  if (bedA != null && bedB != null) {
    let shift = bedA - bedB; if (shift > 720) shift -= 1440; if (shift < -720) shift += 1440;
    if (Math.abs(shift) >= 15) routine.push({ text: `Average bedtime moved ${shift > 0 ? "later" : "earlier"} by ${Math.round(Math.abs(shift))} min (${formatClock(bedB)} → ${formatClock(bedA)}).`, link: "/health" });
  }
  for (const h of ctx.habits) if (h.schedule.effectiveFrom >= period.start && h.schedule.effectiveFrom <= effEnd) routine.push({ text: `Habit "${h.name}" added or rescheduled.`, link: "/habits" });
  sections.push({ title: "Relevant changes in routine", items: routine.length ? routine : [{ text: "No notable routine changes detected." }] });

  // Habit consistency (monthly) / time allocation (monthly)
  if (kind === "monthly") {
    const r = { start: period.start, end: effEnd };
    sections.push({
      title: "Habit consistency",
      items: ctx.habits.length ? ctx.habits.map((h) => { const c = habitConsistency(h, ctx.habitRecords, r); return { text: `${h.name}: ${fmtPct(c.rate)} of recorded applicable days (${c.recorded} recorded, coverage ${fmtPct(c.coverage)}).`, link: "/habits" }; }) : [{ text: "No habits configured." }],
    });
    const tot = (get: (d: (typeof inP)[number]) => number | null | undefined) => inP.reduce((s, d) => s + (get(d) ?? 0), 0);
    sections.push({
      title: "Time allocation (recorded)",
      items: [{ text: `Job ${fmtNum(tot((d) => d.productivity?.jobHours))}h · Business ${fmtNum(tot((d) => d.productivity?.businessHours))}h · Learning ${fmtNum(tot((d) => d.productivity?.learningHours))}h · Focus ${fmtHours(tot((d) => d.productivity?.focusMin))} · Recreational screen ${fmtHours(tot((d) => d.productivity?.screenMin))} · Social ${fmtHours(tot((d) => d.social?.socialMin))}.`, link: "/productivity" }],
    });
    const notable = scanCorrelations(ctx).filter((c) => c.notable);
    sections.push({
      title: "Significant observed patterns",
      items: notable.length ? notable.map((c) => ({ text: `${c.xLabel} and ${c.yLabel}: Spearman ρ = ${c.spearman!.toFixed(2)} over ${c.n} days. Association only — not causation.`, link: "/diagnostics#patterns" })) : [{ text: "No exploratory correlations met the notability criteria." }],
    });
  }

  // Suggestions
  const diags = runDiagnostics(ctx).sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]).filter((d) => d.severity !== "info");
  sections.push({
    title: kind === "weekly" ? "Three suggested adjustments" : "Proposed priorities for next month",
    items: diags.length ? diags.slice(0, 3).map((d) => ({ text: `${d.title} — ${d.action}`, link: d.link })) : [{ text: "No issues detected that call for an adjustment. Keep doing what's working." }],
  });
  if (kind === "monthly") sections.push({ title: "Unresolved diagnostics", items: [{ text: `${diags.length} active observations at the end of the period.`, link: "/diagnostics" }] });

  return { kind, period, previous, generatedFor: effEnd, sections, completeness };
}
