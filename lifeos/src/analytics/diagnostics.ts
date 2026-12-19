/**
 * Rule-based, fully offline diagnostics engine.
 *
 * Each rule inspects recorded data and may emit a candidate with a stable fingerprint. Persisted state
 * (acknowledged/dismissed/snoozed/resolved) is kept per fingerprint, so a recurring observation updates the same
 * card instead of producing duplicates. Safeguard rules (marked `safeguard`) cannot be disabled by thresholds.
 */
import type { Ctx } from "./context";
import { lastDays, avgOf } from "./window";
import { addDays, diffDays, startOfMonth, type ISODate } from "@/lib/dates";
import { flowTotals, spendingByCategory, budgetVsActual } from "@/lib/finance";
import { summarizeBusiness } from "@/lib/business";
import { habitConsistency } from "@/lib/habits";
import { goalStatus } from "./goals";
import { clockStdDev, parseClock } from "@/lib/time";
import { fmtHours, fmtNum, fmtPct } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { pctChange } from "@/lib/stats";

export type Severity = "info" | "opportunity" | "attention" | "important";
export const SEVERITY_RANK: Record<Severity, number> = { important: 3, attention: 2, opportunity: 1, info: 0 };
export const SEVERITY_LABEL: Record<Severity, string> = { info: "Informational", opportunity: "Opportunity", attention: "Needs attention", important: "Important" };

export interface DiagnosticCandidate {
  code: string;
  fingerprint: string;
  system: string;
  title: string;
  severity: Severity;
  observation: string;
  metrics: { label: string; value: string }[];
  comparison: string;
  confidence: "low" | "moderate" | "high";
  uncertainty: string;
  action: string;
  link: string;
  safeguard?: boolean;
}

const conf = (n: number): DiagnosticCandidate["confidence"] => (n >= 6 ? "high" : n >= 4 ? "moderate" : "low");

export function runDiagnostics(ctx: Ctx): DiagnosticCandidate[] {
  const out: DiagnosticCandidate[] = [];
  const t = ctx.settings.targets;
  const th = ctx.settings.analytics.thresholds;
  const cur = ctx.profile.currency;
  const today = ctx.today;
  const L7 = lastDays(ctx.days, today, 7);
  const P7 = lastDays(ctx.days, today, 7, 7);
  const enabled = ctx.settings.analytics.diagnosticsEnabled;

  /* ── Safeguards (always on) ─────────────────────────────────────────── */
  {
    const distress = L7.filter((d) => (d.wellbeing?.mood ?? 10) <= 3 && (d.wellbeing?.stress ?? 0) >= 8);
    if (distress.length >= 4) {
      out.push({
        code: "MND-900", fingerprint: "MND-900", system: "mind", title: "Repeated difficult days recorded", severity: "important",
        observation: `On ${distress.length} of the last 7 days you recorded low mood (≤3) together with high stress (≥8).`,
        metrics: [{ label: "Days with low mood + high stress", value: `${distress.length}/7` }],
        comparison: "Last 7 days", confidence: "moderate",
        uncertainty: "These are informal self-ratings, not a clinical assessment. Only you know the full context.",
        action: "Consider talking with someone you trust — a parent, guardian, teacher, friend or a qualified professional — about how things have been. If you ever feel unsafe, contact local emergency services or a crisis line right away (in the US, call or text 988).",
        link: "/wellbeing", safeguard: true,
      });
    }
    const pain = L7.filter((d) => (d.activity?.discomfort ?? 0) >= 6);
    if (pain.length >= 3) {
      out.push({
        code: "FIT-900", fingerprint: "FIT-900", system: "fitness", title: "Physical discomfort reported repeatedly", severity: "important",
        observation: `You recorded discomfort of 6/10 or higher on ${pain.length} of the last 7 days.`,
        metrics: [{ label: "High-discomfort days", value: `${pain.length}/7` }],
        comparison: "Last 7 days", confidence: conf(pain.length),
        uncertainty: "The app cannot tell what is causing the discomfort.",
        action: "Prioritise rest and do not train through pain. If it persists or is severe, speak with a parent/guardian and a healthcare professional.",
        link: "/performance", safeguard: true,
      });
    }
  }
  if (!enabled) return out;

  /* ── Recovery & health ─────────────────────────────────────────────── */
  {
    const a = avgOf(L7, (d) => d.sleep?.durationMin);
    const p = avgOf(P7, (d) => d.sleep?.durationMin);
    if (a.n >= 3 && p.n >= 3 && p.value! - a.value! >= th.sleepDropMin) {
      const wa = avgOf(L7, (d) => (d.productivity ? (d.productivity.jobHours ?? 0) + (d.productivity.businessHours ?? 0) : null));
      const wp = avgOf(P7, (d) => (d.productivity ? (d.productivity.jobHours ?? 0) + (d.productivity.businessHours ?? 0) : null));
      const lowEnergy = L7.filter((d) => d.sleep?.morningEnergy != null && d.sleep.morningEnergy <= 4).length;
      const workUp = wa.value != null && wp.value != null && wa.value - wp.value >= 0.5;
      out.push({
        code: "REC-002", fingerprint: "REC-002", system: "recovery", title: "Reduced sleep opportunity", severity: "attention",
        observation: `Your average sleep duration declined by ${Math.round(p.value! - a.value!)} minutes compared with the previous week.${lowEnergy ? ` You also reported low morning energy (≤4) on ${lowEnergy} of those days.` : ""}${workUp ? ` Average work hours rose from ${fmtNum(wp.value)}h to ${fmtNum(wa.value)}h per recorded day.` : ""}`,
        metrics: [{ label: "Avg sleep 7D", value: fmtHours(a.value) }, { label: "Prev 7D", value: fmtHours(p.value) }, { label: "Nights recorded", value: `${a.n} / ${p.n}` }],
        comparison: "Last 7 days vs previous 7 days", confidence: conf(Math.min(a.n, p.n)),
        uncertainty: "These observations may be related, but the available information does not establish causation.",
        action: workUp ? "Review your schedule and identify commitments that could be moved to create room for sleep." : "Consider creating more room for sleep before adding additional commitments.",
        link: "/health",
      });
    }
    if (t.sleepHours != null && a.n >= 4 && a.value! < t.sleepHours * 60 - 45) {
      out.push({
        code: "REC-001", fingerprint: "REC-001", system: "health", title: "Sleep below your target", severity: "opportunity",
        observation: `Your 7-day average sleep is ${fmtHours(a.value)}, ${fmtHours(t.sleepHours * 60 - a.value!)} below your ${t.sleepHours}h target.`,
        metrics: [{ label: "Avg sleep", value: fmtHours(a.value) }, { label: "Target", value: `${t.sleepHours}h` }],
        comparison: "Last 7 days vs configured target", confidence: conf(a.n), uncertainty: "Self-reported times can differ from actual sleep.",
        action: t.bedtime ? `Try moving lights-out toward your planned ${t.bedtime} on the next few weeknights.` : "Pick a planned bedtime in Settings → Targets and track it for two weeks.",
        link: "/health",
      });
    }
    const L14 = lastDays(ctx.days, today, 14);
    const beds = L14.map((d) => parseClock(d.sleep?.bedtime)).filter((x): x is number => x != null);
    const sd = clockStdDev(beds);
    if (beds.length >= 7 && sd != null && sd > 60) {
      out.push({
        code: "REC-003", fingerprint: "REC-003", system: "health", title: "Variable bedtime", severity: "opportunity",
        observation: `Your bedtime varied by about ±${Math.round(sd)} minutes (circular standard deviation) over the last 14 days.`,
        metrics: [{ label: "Bedtime variability", value: `±${Math.round(sd)} min` }, { label: "Nights", value: String(beds.length) }],
        comparison: "Last 14 days", confidence: conf(beds.length / 2),
        uncertainty: "Weekend schedules often differ; variability alone does not say how you feel.",
        action: "Choose a consistent wind-down time and keep it within about 30 minutes on most nights for two weeks, then compare.",
        link: "/health",
      });
    }
    const meals = L7.filter((d) => d.activity?.regularMeals === "no").length;
    if (meals >= 3) {
      out.push({
        code: "HLT-004", fingerprint: "HLT-004", system: "health", title: "Irregular meals", severity: "opportunity",
        observation: `You recorded not eating regular meals on ${meals} of the last 7 days.`,
        metrics: [{ label: "Irregular-meal days", value: `${meals}/7` }], comparison: "Last 7 days", confidence: conf(meals),
        uncertainty: "This tracks regularity only, not what or how much you eat.",
        action: "Plan one reliable meal slot on your busiest days (e.g. prepare lunch the night before).", link: "/health",
      });
    }
  }

  /* ── Fitness ───────────────────────────────────────────────────────── */
  if (t.activeDaysPerWeek != null && t.activeDaysPerWeek > 0) {
    const L14 = lastDays(ctx.days, today, 14);
    const rec = L14.filter((d) => d.activity?.active != null);
    const act = rec.filter((d) => d.activity?.active).length;
    if (rec.length >= 8 && act === 0) {
      out.push({
        code: "FIT-002", fingerprint: "FIT-002", system: "fitness", title: "No recorded activity for two weeks", severity: "opportunity",
        observation: `None of the ${rec.length} recorded days in the last two weeks included physical activity. Your target is ${t.activeDaysPerWeek} days per week.`,
        metrics: [{ label: "Active days 14D", value: "0" }], comparison: "Last 14 days", confidence: conf(rec.length / 2),
        uncertainty: "Rest periods can be appropriate, e.g. during illness or exams.",
        action: "Schedule one short, enjoyable session this week rather than a big plan.", link: "/performance",
      });
    }
  }

  /* ── Finance ───────────────────────────────────────────────────────── */
  if (ctx.txs.length) {
    const ms = startOfMonth(today);
    const elapsed = diffDays(today, ms);
    const prevStart = startOfMonth(addDays(ms, -1));
    const prevSame = { start: prevStart, end: addDays(prevStart, elapsed) };
    const curR = { start: ms, end: today };
    const disc = new Set(ctx.budgets.filter((b) => b.discretionary).map((b) => b.category));
    const discSpend = (r: { start: ISODate; end: ISODate }) =>
      spendingByCategory(ctx.txs, r, "personal").filter((x) => disc.size === 0 || disc.has(x.category)).reduce((a, b) => a + b.cents, 0);
    const dc = discSpend(curR);
    const dp = discSpend(prevSame);
    const ch = pctChange(dc, dp);
    const fc = flowTotals(ctx.txs, curR, "personal");
    const fp = flowTotals(ctx.txs, prevSame, "personal");
    if (elapsed >= 6 && ch != null && ch * 100 >= th.spendIncreasePct && dc - dp >= 2000) {
      const incomeFlat = fp.incomeCents > 0 && Math.abs(pctChange(fc.incomeCents, fp.incomeCents) ?? 1) < 0.05;
      const savingsDown = fc.savingsCents < fp.savingsCents;
      const top = spendingByCategory(ctx.txs, curR, "personal").filter((x) => disc.size === 0 || disc.has(x.category)).slice(0, 3);
      out.push({
        code: "FIN-004", fingerprint: "FIN-004:" + ms, system: "finance", title: savingsDown ? "Income allocation imbalance" : "Discretionary spending increase",
        severity: savingsDown ? "attention" : "opportunity",
        observation: `Your discretionary expenses increased by ${formatMoney(dc - dp, cur)} (${fmtPct(ch)}) compared with the same point last month${incomeFlat ? " while income remained unchanged" : ""}${savingsDown ? ", and savings contributions declined" : ""}.`,
        metrics: [
          { label: "Discretionary MTD", value: formatMoney(dc, cur) }, { label: "Same period last month", value: formatMoney(dp, cur) },
          { label: "Top categories", value: top.map((x) => x.category).join(", ") || "—" },
        ],
        comparison: `Day 1–${elapsed + 1} of this month vs the same days last month`, confidence: elapsed >= 14 ? "high" : "moderate",
        uncertainty: "Timing of one-off purchases can distort partial-month comparisons.",
        action: "Review the three largest discretionary spending categories.", link: "/finance",
      });
    }
    const L30 = { start: addDays(today, -29), end: today };
    const f30 = flowTotals(ctx.txs, L30, "personal");
    if (f30.count >= 5 && f30.cashFlowCents < 0) {
      out.push({
        code: "FIN-001", fingerprint: "FIN-001", system: "finance", title: "Negative personal cash flow", severity: "attention",
        observation: `Over the last 30 days, net personal expenses (${formatMoney(f30.netExpenseCents, cur)}) exceeded income (${formatMoney(f30.incomeCents, cur)}) by ${formatMoney(-f30.cashFlowCents, cur)}.`,
        metrics: [{ label: "Income 30D", value: formatMoney(f30.incomeCents, cur) }, { label: "Net expenses 30D", value: formatMoney(f30.netExpenseCents, cur) }],
        comparison: "Last 30 days", confidence: "moderate",
        uncertainty: "Only recorded transactions are included; unrecorded income or spending changes this picture.",
        action: "Check whether this was a one-off purchase or a recurring pattern, and adjust next month's budget accordingly.", link: "/finance",
      });
    }
    for (const b of budgetVsActual(ctx.budgets, ctx.txs, curR)) {
      if (b.ratio != null && b.ratio > 1) {
        out.push({
          code: "FIN-006", fingerprint: `FIN-006:${b.category}:${ms}`, system: "finance", title: `Budget exceeded: ${b.category}`, severity: "opportunity",
          observation: `You've spent ${formatMoney(b.actualCents, cur)} on ${b.category} this month against a ${formatMoney(b.limitCents, cur)} budget (${fmtPct(b.ratio)}).`,
          metrics: [{ label: "Spent", value: formatMoney(b.actualCents, cur) }, { label: "Budget", value: formatMoney(b.limitCents, cur) }],
          comparison: "This month to date", confidence: "high", uncertainty: "Category assignment depends on how transactions were labelled.",
          action: "Decide whether the budget is unrealistic (revise it) or whether spending should pause for the rest of the month.", link: "/finance",
        });
      }
    }
    if (t.monthlySavingsCents && fp.savingsCents > 0 && elapsed >= 10 && fc.savingsCents < fp.savingsCents * 0.6) {
      out.push({
        code: "FIN-002", fingerprint: "FIN-002:" + ms, system: "finance", title: "Savings contributions slowed", severity: "opportunity",
        observation: `You've contributed ${formatMoney(fc.savingsCents, cur)} to savings this month vs ${formatMoney(fp.savingsCents, cur)} by the same point last month.`,
        metrics: [{ label: "Saved MTD", value: formatMoney(fc.savingsCents, cur) }, { label: "Same point last month", value: formatMoney(fp.savingsCents, cur) }],
        comparison: "Month to date vs same days last month", confidence: "moderate", uncertainty: "Contributions may simply be scheduled later in the month.",
        action: "If possible, schedule the contribution right after income arrives.", link: "/finance",
      });
    }
  }

  /* ── Business ──────────────────────────────────────────────────────── */
  for (const b of ctx.businesses.filter((x) => x.status === "active")) {
    const stats = ctx.bizStats.filter((s) => s.businessId === b.id);
    const txs = ctx.txs.filter((x) => x.businessId === b.id);
    const r = { start: addDays(today, -29), end: today };
    const p = { start: addDays(today, -59), end: addDays(today, -30) };
    const a = summarizeBusiness(txs, stats, r);
    const z = summarizeBusiness(txs, stats, p);
    const revG = pctChange(a.revenueCents, z.revenueCents);
    const opexG = pctChange(a.operatingExpensesCents, z.operatingExpensesCents);
    if (revG != null && revG > 0.05 && a.operatingProfitCents < z.operatingProfitCents && opexG != null && opexG > revG) {
      out.push({
        code: "BUS-007", fingerprint: `BUS-007:${b.id}`, system: "business", title: "Revenue growth without profit growth", severity: "attention",
        observation: `${b.name}: revenue increased by ${fmtPct(revG)}, but operating expenses increased by ${fmtPct(opexG)}, so operating profit fell from ${formatMoney(z.operatingProfitCents, cur)} to ${formatMoney(a.operatingProfitCents, cur)}.`,
        metrics: [
          { label: "Revenue 30D", value: formatMoney(a.revenueCents, cur) }, { label: "Op. expenses 30D", value: formatMoney(a.operatingExpensesCents, cur) },
          { label: "Op. profit 30D", value: formatMoney(a.operatingProfitCents, cur) },
        ],
        comparison: "Last 30 days vs previous 30 days", confidence: "moderate", uncertainty: "Expense timing (e.g. inventory bought ahead) can shift between periods.",
        action: "Identify which expense categories are growing faster than revenue.", link: `/business?b=${b.id}`,
      });
    }
    if (a.roas != null && a.advertisingCents >= 2000 && a.roas < 1) {
      out.push({
        code: "BUS-010", fingerprint: `BUS-010:${b.id}`, system: "business", title: "Advertising returning less than it costs", severity: "attention",
        observation: `${b.name}: attributed ad revenue was ${fmtNum(a.roas, 2)}× ad spend over the last 30 days (${formatMoney(a.attributedAdRevenueCents, cur)} on ${formatMoney(a.advertisingCents, cur)}).`,
        metrics: [{ label: "ROAS 30D", value: `${fmtNum(a.roas, 2)}×` }],
        comparison: "Last 30 days", confidence: "moderate", uncertainty: "Attribution figures come from ad platforms and are imprecise.",
        action: "Pause or reduce the lowest-performing campaigns and re-test with a smaller budget.", link: `/business?b=${b.id}`,
      });
    }
    if (b.operatingBudgetCents != null && a.operatingExpensesCents > b.operatingBudgetCents && a.operatingProfitCents < 0) {
      out.push({
        code: "BUS-012", fingerprint: `BUS-012:${b.id}`, system: "business", title: "Operating cash may be insufficient", severity: "attention",
        observation: `${b.name}: operating expenses over the last 30 days (${formatMoney(a.operatingExpensesCents, cur)}) exceeded your available operating budget (${formatMoney(b.operatingBudgetCents, cur)}) while profit was negative.`,
        metrics: [{ label: "Opex 30D", value: formatMoney(a.operatingExpensesCents, cur) }, { label: "Operating budget", value: formatMoney(b.operatingBudgetCents, cur) }],
        comparison: "Last 30 days", confidence: "moderate", uncertainty: "Payout timing is not tracked.",
        action: "Check expected payouts against upcoming expenses before committing new spending.", link: `/business?b=${b.id}`,
      });
    }
    for (const m of ctx.bizMilestones.filter((m) => m.businessId === b.id && !m.completedAt && m.dueDate && m.dueDate < today && (m.hoursSpent ?? 0) >= 8)) {
      out.push({
        code: "BUS-004", fingerprint: `BUS-004:${m.id}`, system: "business", title: "Hours invested without milestone completion", severity: "opportunity",
        observation: `You've logged ${fmtNum(m.hoursSpent)} hours toward "${m.title}" and it is past its due date (${m.dueDate}).`,
        metrics: [{ label: "Hours", value: fmtNum(m.hoursSpent) }, { label: "Due", value: m.dueDate! }],
        comparison: "Milestone record", confidence: "high", uncertainty: "Hours may have produced useful work not captured by this milestone.",
        action: "Review whether the work was directed toward the intended outcome, and redefine the next concrete step.", link: `/business?b=${b.id}`,
      });
    }
  }

  /* ── Productivity ──────────────────────────────────────────────────── */
  {
    const notDone = L7.filter((d) => d.productivity?.prioritiesDone === "no").length;
    if (notDone >= 3) {
      out.push({
        code: "PRD-011", fingerprint: "PRD-011", system: "productivity", title: "Planned priorities repeatedly deferred", severity: "attention",
        observation: `Planned priorities were not completed on ${notDone} of the last 7 days.`,
        metrics: [{ label: "Days not completed", value: `${notDone}/7` }], comparison: "Last 7 days", confidence: conf(notDone + 2),
        uncertainty: "Priorities may have been too large, or unexpected events took precedence.",
        action: "Break the tasks into smaller, clearly defined next actions.", link: "/productivity",
      });
    }
    const a = avgOf(L7, (d) => d.productivity?.screenMin);
    const p = avgOf(P7, (d) => d.productivity?.screenMin);
    if (a.n >= 4 && p.n >= 4 && a.value! - p.value! >= th.screenIncreaseMin) {
      out.push({
        code: "PRD-004", fingerprint: "PRD-004", system: "productivity", title: "Recreational screen time increased", severity: "opportunity",
        observation: `Average recreational screen time rose from ${fmtHours(p.value)} to ${fmtHours(a.value)} per recorded day.`,
        metrics: [{ label: "7D avg", value: fmtHours(a.value) }, { label: "Prev 7D", value: fmtHours(p.value) }],
        comparison: "Last 7 days vs previous 7 days", confidence: conf(Math.min(a.n, p.n)),
        uncertainty: "Recreation is legitimate; this only flags a change relative to your own baseline.",
        action: t.screenMinPerDay ? `Decide in advance when screen time ends today (your target: ${fmtHours(t.screenMinPerDay)}).` : "Pick one time window to keep screen-free and see how it compares.",
        link: "/productivity",
      });
    }
  }

  /* ── Learning ──────────────────────────────────────────────────────── */
  if (t.learningHoursPerWeek) {
    const rec = L7.filter((d) => d.productivity?.learningHours != null);
    const hrs = rec.reduce((s, d) => s + (d.productivity!.learningHours ?? 0), 0);
    if (rec.length >= 5 && hrs < t.learningHoursPerWeek * 0.5) {
      out.push({
        code: "LRN-001", fingerprint: "LRN-001", system: "learning", title: "Learning time below weekly target", severity: "opportunity",
        observation: `You recorded ${fmtNum(hrs)}h of learning over the last 7 days against a ${t.learningHoursPerWeek}h weekly target.`,
        metrics: [{ label: "Learning 7D", value: `${fmtNum(hrs)}h` }], comparison: "Last 7 days vs target", confidence: conf(rec.length),
        uncertainty: "Unrecorded days are not counted.", action: "Book two fixed learning blocks this week.", link: "/productivity",
      });
    }
  }

  /* ── Mind ──────────────────────────────────────────────────────────── */
  {
    const s = avgOf(L7, (d) => d.wellbeing?.stress);
    if (s.n >= 4 && s.value! >= th.stressHigh && !out.some((o) => o.code === "MND-900")) {
      const coping = new Map<string, number>();
      for (const d of ctx.days) for (const c of d.wellbeing?.copingStrategies ?? []) coping.set(c, (coping.get(c) ?? 0) + 1);
      const top = [...coping.entries()].sort((a, b) => b[1] - a[1])[0];
      out.push({
        code: "MND-002", fingerprint: "MND-002", system: "mind", title: "Elevated stress this week", severity: "attention",
        observation: `Your average self-rated stress over the last 7 days was ${fmtNum(s.value)}/10.`,
        metrics: [{ label: "Stress 7D", value: fmtNum(s.value) }, { label: "Days recorded", value: String(s.n) }],
        comparison: "Last 7 days", confidence: conf(s.n), uncertainty: "Self-ratings are personal observations, not diagnoses.",
        action: `${top ? `"${top[0]}" is the strategy you've recorded most often — consider making room for it. ` : ""}If stress stays high, talking with someone you trust can help.`,
        link: "/wellbeing",
      });
    }
  }

  /* ── Habits ────────────────────────────────────────────────────────── */
  {
    const r = { start: addDays(today, -29), end: today };
    const pr = { start: addDays(today, -59), end: addDays(today, -30) };
    for (const h of ctx.habits) {
      const c = habitConsistency(h, ctx.habitRecords, r);
      const p = habitConsistency(h, ctx.habitRecords, pr);
      if (c.rate != null && c.recorded >= 10 && c.rate < th.habitConsistencyLow) {
        out.push({
          code: "HAB-003", fingerprint: `HAB-003:${h.id}`, system: "habits", title: `Low consistency: ${h.name}`, severity: "opportunity",
          observation: `${h.name} was completed on ${fmtPct(c.rate)} of recorded applicable days over the last 30 days.`,
          metrics: [{ label: "Consistency", value: fmtPct(c.rate) }, { label: "Recorded days", value: String(c.recorded) }],
          comparison: "Last 30 days", confidence: conf(c.recorded / 3),
          uncertainty: "The habit's target or schedule may not fit your current routine.",
          action: h.cessation ? "Setbacks are part of the process. Review the triggers you've recorded and plan one alternative response for the most common one." : "Make it smaller (e.g. a 2-minute version) or move it to a more reliable time of day.",
          link: "/habits",
        });
      }
      if (c.rate != null && p.rate != null && c.recorded >= 10 && p.recorded >= 10 && c.rate - p.rate >= 0.15) {
        out.push({
          code: "HAB-001", fingerprint: `HAB-001:${h.id}`, system: "habits", title: `Improving: ${h.name}`, severity: "info",
          observation: `${h.name} consistency rose from ${fmtPct(p.rate)} to ${fmtPct(c.rate)}.`,
          metrics: [{ label: "Last 30D", value: fmtPct(c.rate) }, { label: "Previous 30D", value: fmtPct(p.rate) }],
          comparison: "Last 30 days vs previous 30 days", confidence: "moderate", uncertainty: "—",
          action: "Note what changed so you can reuse it for other habits.", link: "/habits",
        });
      }
    }
  }

  /* ── Goals ─────────────────────────────────────────────────────────── */
  for (const g of ctx.goals.filter((g) => g.status === "active")) {
    const s = goalStatus(g, ctx);
    if (s.atRisk) {
      out.push({
        code: "GOL-002", fingerprint: `GOL-002:${g.id}`, system: "goals", title: `Deadline at risk: ${g.name}`, severity: "attention",
        observation: g.deadline && g.deadline < today
          ? `The deadline (${g.deadline}) has passed with ${fmtPct(s.progress)} progress.`
          : `At the current rate, projected completion is ${s.forecastDate}, after the ${g.deadline} deadline.`,
        metrics: [{ label: "Progress", value: fmtPct(s.progress) }, { label: "Forecast", value: s.forecastDate ?? "—" }, { label: "Deadline", value: g.deadline ?? "—" }],
        comparison: "Since goal start", confidence: "low", uncertainty: s.forecastNote,
        action: "Either increase the rate (what's one extra step per week?) or revise the deadline — revising keeps your history.", link: "/goals",
      });
    }
    if (s.lastProgressDate && diffDays(today, s.lastProgressDate) > 30 && g.measurement === "manual") {
      out.push({
        code: "GOL-005", fingerprint: `GOL-005:${g.id}`, system: "goals", title: `No progress update in 30+ days: ${g.name}`, severity: "info",
        observation: `The last recorded progress for "${g.name}" was on ${s.lastProgressDate}.`,
        metrics: [{ label: "Days since update", value: String(diffDays(today, s.lastProgressDate)) }],
        comparison: "Goal history", confidence: "high", uncertainty: "Progress may have happened without being recorded.",
        action: "Record current progress, or pause the goal if it's no longer a priority.", link: "/goals",
      });
    }
  }

  /* ── Data completeness ─────────────────────────────────────────────── */
  {
    const L14 = lastDays(ctx.days, today, 14);
    const first = ctx.days[0]?.date;
    if (first && diffDays(today, first) >= 14 && L14.length < 7) {
      out.push({
        code: "DAT-001", fingerprint: "DAT-001", system: "habits", title: "Sparse recent check-ins", severity: "info",
        observation: `Check-ins were recorded on ${L14.length} of the last 14 days, so trends below are less reliable.`,
        metrics: [{ label: "Coverage 14D", value: `${L14.length}/14` }], comparison: "Last 14 days", confidence: "high",
        uncertainty: "—", action: "A short check-in (even just sleep and mood) keeps the record useful.", link: "/checkin",
      });
    }
  }
  return out;
}
