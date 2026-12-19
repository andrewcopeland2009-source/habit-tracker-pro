import "server-only";
import { cache } from "react";
import * as s from "@/db/schema";
import { conn, type Conn } from "@/db/client";
import type { Ctx } from "@/analytics/context";
import { setDateFormat } from "@/lib/format";
import { setWeekStart } from "@/lib/dates";
import {
  getProfile, getSettings, getToday, loadAccounts, loadBusinesses, loadDays, loadGoals, loadHabitRecords, loadHabits, loadMetrics, loadTransactions,
} from "./repo";

export function buildCtx(c: Conn): Ctx {
  const p = getProfile(c);
  const acc = loadAccounts(c);
  const biz = loadBusinesses(c);
  const met = loadMetrics(c);
  return {
    today: getToday(c),
    profile: { name: p.name, ageRange: p.ageRange, timeZone: p.timeZone, currency: p.currency, onboarded: p.onboarded },
    settings: getSettings(c),
    days: loadDays(c),
    txs: loadTransactions(c),
    habits: loadHabits(c),
    habitRecords: loadHabitRecords(c),
    goals: loadGoals(c),
    accounts: acc.accounts,
    balances: acc.balances,
    businesses: biz.businesses,
    bizStats: biz.stats,
    bizMilestones: biz.milestones,
    metrics: met.metrics,
    observations: met.observations,
    budgets: c.db.select().from(s.budgets).all(),
    recurring: c.db.select().from(s.recurringItems).all(),
  };
}

/** One context per request (React cache dedupes across server components). */
export const getCtx = cache(async () => {
  const c = await conn();
  const ctx = buildCtx(c);
  setDateFormat(ctx.settings.preferences.dateFormat);
  setWeekStart(ctx.settings.preferences.weekStartsMonday);
  return { c, ctx };
});
