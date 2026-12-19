/** Command Center summary metrics. Each returns a display value and the basis it was computed from. */
import type { Ctx } from "./context";
import { lastDays, avgOf } from "./window";
import { addDays, startOfMonth, resolveRange } from "@/lib/dates";
import { flowTotals, netWorthAt } from "@/lib/finance";
import { summarizeBusiness } from "@/lib/business";
import { habitConsistency } from "@/lib/habits";
import { goalStatus } from "./goals";
import { fmtHours, fmtNum, fmtPct } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export interface SummaryMetric { key: string; label: string; value: string; sub: string; tone?: "pos" | "warn" | "alert" | "info"; spark?: (number | null)[]; href: string }

export function summaryMetrics(ctx: Ctx, keys: string[]): SummaryMetric[] {
  const cur = ctx.profile.currency;
  const L7 = lastDays(ctx.days, ctx.today, 7);
  const ms = startOfMonth(ctx.today);
  const spark = (get: (d: (typeof ctx.days)[number]) => number | null | undefined) => {
    const by = new Map(ctx.days.map((d) => [d.date, d]));
    return Array.from({ length: 21 }, (_, i) => { const d = by.get(addDays(ctx.today, i - 20)); return d ? get(d) ?? null : null; });
  };
  const out: Record<string, () => SummaryMetric> = {
    entries_month: () => {
      const n = ctx.days.filter((d) => d.date >= ms).length;
      const elapsed = Number(ctx.today.slice(8, 10));
      return { key: "entries_month", label: "Entries this month", value: `${n}/${elapsed}`, sub: "Check-ins recorded / days elapsed", href: "/timeline" };
    },
    avg_sleep: () => {
      const a = avgOf(L7, (d) => d.sleep?.durationMin);
      const t = ctx.settings.targets.sleepHours;
      return { key: "avg_sleep", label: "Average sleep 7D", value: fmtHours(a.value), sub: `${a.n} nights${t ? ` · target ${t}h` : ""}`, spark: spark((d) => d.sleep?.durationMin), href: "/health" };
    },
    savings_progress: () => {
      const goal = ctx.settings.targets.savingsGoalCents;
      const saved = flowTotals(ctx.txs).savingsCents;
      return { key: "savings_progress", label: "Savings progress", value: goal ? fmtPct(Math.min(1, saved / goal)) : formatMoney(saved, cur, { compact: true }), sub: goal ? `${formatMoney(saved, cur, { compact: true })} of ${formatMoney(goal, cur, { compact: true })} (all-time contributions)` : "All-time savings contributions · no goal set", href: "/finance" };
    },
    biz_revenue: () => {
      const s = summarizeBusiness(ctx.txs, ctx.bizStats, { start: ms, end: ctx.today });
      return { key: "biz_revenue", label: "Business revenue MTD", value: formatMoney(s.revenueCents, cur, { compact: true }), sub: "Gross sales — not profit", href: "/business" };
    },
    biz_profit: () => {
      const s = summarizeBusiness(ctx.txs, ctx.bizStats, { start: ms, end: ctx.today });
      return { key: "biz_profit", label: "Operating profit MTD", value: formatMoney(s.operatingProfitCents, cur, { compact: true, sign: true }), sub: "Net revenue − all business expenses", tone: s.operatingProfitCents < 0 ? "warn" : undefined, href: "/business" };
    },
    focus: () => {
      const rec = L7.filter((d) => d.productivity?.focusMin != null);
      const tot = rec.reduce((a, d) => a + (d.productivity!.focusMin ?? 0), 0);
      return { key: "focus", label: "Focused work 7D", value: fmtHours(tot), sub: `${rec.length} days recorded`, spark: spark((d) => d.productivity?.focusMin), href: "/productivity" };
    },
    goal_progress: () => {
      const act = ctx.goals.filter((g) => g.status === "active");
      const ps = act.map((g) => goalStatus(g, ctx).progress).filter((x): x is number => x != null);
      const avg = ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : null;
      return { key: "goal_progress", label: "Goal progress", value: fmtPct(avg), sub: `Mean across ${ps.length} measurable active goals`, href: "/goals" };
    },
    habit_consistency: () => {
      const r = resolveRange("30d", ctx.today);
      const rates = ctx.habits.map((h) => habitConsistency(h, ctx.habitRecords, r).rate).filter((x): x is number => x != null);
      const avg = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null;
      return { key: "habit_consistency", label: "Habit consistency 30D", value: fmtPct(avg), sub: `${ctx.habits.length} active habits`, href: "/habits" };
    },
    energy_trend: () => {
      const a = avgOf(L7, (d) => d.sleep?.morningEnergy);
      const p = avgOf(lastDays(ctx.days, ctx.today, 7, 7), (d) => d.sleep?.morningEnergy);
      const delta = a.value != null && p.value != null ? a.value - p.value : null;
      return { key: "energy_trend", label: "Energy trend", value: a.value == null ? "—" : `${fmtNum(a.value)}/10`, sub: delta == null ? "Not enough data for a comparison" : `${delta >= 0 ? "+" : ""}${delta.toFixed(1)} vs previous 7D`, tone: delta != null && Math.abs(delta) >= 0.5 ? (delta > 0 ? "pos" : "warn") : undefined, spark: spark((d) => d.sleep?.morningEnergy), href: "/health" };
    },
    net_worth: () => {
      const nw = netWorthAt(ctx.accounts, ctx.balances, ctx.today);
      return { key: "net_worth", label: "Net worth", value: nw.accountsWithData ? formatMoney(nw.netWorthCents, cur, { compact: true }) : "—", sub: nw.accountsWithData ? `${nw.accountsWithData} accounts with balances` : "Record account balances to compute", href: "/finance" };
    },
    cash_flow: () => {
      const f = flowTotals(ctx.txs, { start: ms, end: ctx.today }, "personal");
      return { key: "cash_flow", label: "Cash flow MTD", value: formatMoney(f.cashFlowCents, cur, { compact: true, sign: true }), sub: "Income − net personal expenses", href: "/finance" };
    },
    screen: () => {
      const a = avgOf(L7, (d) => d.productivity?.screenMin);
      return { key: "screen", label: "Recreational screen 7D", value: fmtHours(a.value), sub: `Average of ${a.n} recorded days`, spark: spark((d) => d.productivity?.screenMin), href: "/productivity" };
    },
  };
  return keys.filter((k) => k in out).map((k) => out[k]());
}
