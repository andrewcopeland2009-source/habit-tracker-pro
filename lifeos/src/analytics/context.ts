/** The full in-memory analytical context. Built by server/context.ts; pure functions consume it. */
import type { DayRecord, Habit, HabitRecord, Tx } from "@/lib/types";
import type { Settings } from "@/lib/settings";
import type { ISODate } from "@/lib/dates";

export interface GoalCtx {
  id: number; name: string; description: string | null; category: string; startDate: string; deadline: string | null;
  baseline: number | null; target: number | null; unit: string | null; measurement: string; sourceRef: string | null;
  priority: string; status: string; parentId: number | null; notes: string | null; createdAt: string; updatedAt: string;
  relatedMetrics: string[];
  milestones: { id: number; goalId: number; title: string; dueDate: string | null; completedAt: string | null; isNextAction: boolean; dependsOn: number | null; sortOrder: number }[];
  progress: { id: number; goalId: number; date: string; value: number; note: string | null }[];
}

export interface Ctx {
  today: ISODate;
  profile: { name: string | null; ageRange: string | null; timeZone: string; currency: string; onboarded: boolean };
  settings: Settings;
  days: DayRecord[];
  txs: Tx[];
  habits: Habit[];
  habitRecords: HabitRecord[];
  goals: GoalCtx[];
  accounts: { id: number; name: string; kind: "asset" | "liability"; type: string; archived: boolean }[];
  balances: { id: number; accountId: number; date: string; balanceCents: number }[];
  businesses: { id: number; name: string; status: string; operatingBudgetCents: number | null; startDate: string | null }[];
  bizStats: { businessId: number; date: string; orders: number | null; visitors: number | null; newCustomers: number | null; attributedAdRevenueCents: number | null; hours: number | null }[];
  bizMilestones: { id: number; businessId: number; title: string; dueDate: string | null; completedAt: string | null; hoursSpent: number | null }[];
  metrics: { id: number; key: string; name: string; category: string; unit: string | null; direction: string; target: number | null; aggregation: string; archived: boolean; min: number | null; max: number | null; precision: number; inputType: string; chart: string; inCheckin: boolean; description: string | null }[];
  observations: { metricId: number; date: string; value: number }[];
  budgets: { category: string; monthlyLimitCents: number; discretionary: boolean }[];
  recurring: { id: number; name: string; amountCents: number; cadence: string; nextDue: string; category: string; scope: string; active: boolean }[];
}

/** Reconstruct the context as it was known on `asOf`: nothing recorded after that date leaks in. */
export function sliceCtx(ctx: Ctx, asOf: ISODate): Ctx {
  const le = (d: string | null | undefined) => !!d && d.slice(0, 10) <= asOf;
  return {
    ...ctx,
    today: asOf,
    days: ctx.days.filter((d) => d.date <= asOf),
    txs: ctx.txs.filter((t) => t.date <= asOf),
    habits: ctx.habits.filter((h) => h.schedule.effectiveFrom <= asOf),
    habitRecords: ctx.habitRecords.filter((r) => r.date <= asOf),
    goals: ctx.goals
      .filter((g) => g.startDate <= asOf)
      .map((g) => ({
        ...g,
        status: g.status === "completed" && !le(g.updatedAt) ? "active" : g.status,
        milestones: g.milestones.map((m) => ({ ...m, completedAt: le(m.completedAt) ? m.completedAt : null })),
        progress: g.progress.filter((p) => p.date <= asOf),
      })),
    balances: ctx.balances.filter((b) => b.date <= asOf),
    bizStats: ctx.bizStats.filter((b) => b.date <= asOf),
    bizMilestones: ctx.bizMilestones.map((m) => ({ ...m, completedAt: le(m.completedAt) ? m.completedAt : null })),
    observations: ctx.observations.filter((o) => o.date <= asOf),
  };
}
