"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import * as s from "@/db/schema";
import { guarded } from "@/server/auth";
import { isoDate } from "@/lib/validation";
import { toCents } from "@/lib/money";
import { addEvent } from "@/server/repo";
import { run, fdObj } from "./util";

const blank = (v: unknown) => (v === "" || v === undefined ? null : v);
const optNum = z.preprocess(blank, z.coerce.number().min(0).nullable());

export async function upsertBusinessAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = z.object({
      id: z.coerce.number().int().optional(), name: z.string().trim().min(1).max(80), description: z.preprocess(blank, z.string().max(1000).nullable()),
      startDate: z.preprocess(blank, isoDate.nullable()), businessType: z.preprocess(blank, z.string().max(60).nullable()),
      status: z.enum(["idea", "active", "paused", "closed"]), operatingBudget: optNum, goals: z.preprocess(blank, z.string().max(2000).nullable()),
      notes: z.preprocess(blank, z.string().max(4000).nullable()), customMetrics: z.preprocess(blank, z.string().max(500).nullable()),
    }).parse(fdObj(fd));
    const custom = v.customMetrics ? v.customMetrics.split(",").map((x) => x.trim()).filter(Boolean).map((label) => ({ key: label.toLowerCase().replace(/[^a-z0-9]+/g, "_"), label, unit: "" })) : [];
    const row = { name: v.name, description: v.description, startDate: v.startDate, businessType: v.businessType, status: v.status, operatingBudgetCents: v.operatingBudget == null ? null : toCents(v.operatingBudget), goals: v.goals, notes: v.notes, customMetrics: JSON.stringify(custom) };
    if (v.id) c.db.update(s.businesses).set(row).where(eq(s.businesses.id, v.id)).run();
    else {
      c.db.insert(s.businesses).values(row).run();
      addEvent(c, new Date().toISOString().slice(0, 10), "business", `Business added: ${v.name}`, null, "/business");
    }
  }, "Business saved.");
}

export async function deleteBusinessAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.businesses).where(eq(s.businesses.id, id)).run(); }, "Business deleted.");
}

export async function upsertBizStatsAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const o = fdObj(fd);
    const v = z.object({ businessId: z.coerce.number().int(), date: isoDate, orders: optNum, visitors: optNum, newCustomers: optNum, attributedAdRevenue: optNum, hours: optNum }).parse(o);
    const custom: Record<string, number> = {};
    for (const [k, val] of Object.entries(o)) if (k.startsWith("custom_") && val !== "") { const n = Number(val); if (Number.isFinite(n)) custom[k.slice(7)] = n; }
    const row = { orders: v.orders, visitors: v.visitors, newCustomers: v.newCustomers, attributedAdRevenueCents: v.attributedAdRevenue == null ? null : toCents(v.attributedAdRevenue), hours: v.hours, custom: Object.keys(custom).length ? JSON.stringify(custom) : null };
    c.db.insert(s.businessDailyStats).values({ businessId: v.businessId, date: v.date, ...row })
      .onConflictDoUpdate({ target: [s.businessDailyStats.businessId, s.businessDailyStats.date], set: row }).run();
  }, "Business metrics saved.");
}

export async function upsertBizMilestoneAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = z.object({ id: z.coerce.number().int().optional(), businessId: z.coerce.number().int(), title: z.string().trim().min(1).max(120), dueDate: z.preprocess(blank, isoDate.nullable()), hoursSpent: optNum }).parse(fdObj(fd));
    if (v.id) c.db.update(s.businessMilestones).set({ title: v.title, dueDate: v.dueDate, hoursSpent: v.hoursSpent }).where(eq(s.businessMilestones.id, v.id)).run();
    else c.db.insert(s.businessMilestones).values(v).run();
  }, "Milestone saved.");
}

export async function toggleBizMilestoneAction(id: number, today: string) {
  return run(async () => {
    const c = await guarded();
    const m = c.db.select().from(s.businessMilestones).where(eq(s.businessMilestones.id, id)).get();
    if (!m) throw new Error("Milestone not found.");
    const completedAt = m.completedAt ? null : today;
    c.db.update(s.businessMilestones).set({ completedAt }).where(eq(s.businessMilestones.id, id)).run();
    if (completedAt) addEvent(c, today, "business", `Milestone completed: ${m.title}`, null, `/business?b=${m.businessId}`);
  });
}

export async function deleteBizMilestoneAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.businessMilestones).where(eq(s.businessMilestones.id, id)).run(); });
}
