/**
 * Transactional write of one nightly check-in. Everything for the date is written atomically or not at all.
 * Re-saving a date replaces that date's records (editing history), so every statistic derived from it is
 * recalculated on the next read: analytics are never cached.
 */
import { and, eq } from "drizzle-orm";
import * as s from "@/db/schema";
import type { Conn } from "@/db/client";
import type { CheckinInput } from "@/lib/validation";
import { sleepDuration } from "@/lib/time";
import { toCents } from "@/lib/money";

const allNull = (o: Record<string, unknown>) =>
  Object.values(o).every((v) => v === null || v === undefined || (Array.isArray(v) && v.length === 0));

const nowIso = () => new Date().toISOString();

export interface SaveResult {
  entryId: number;
  created: boolean;
  systems: string[];
}

export function saveCheckin(c: Conn, input: CheckinInput): SaveResult {
  const systems = new Set<string>();
  return c.sqlite.transaction(() => {
    const existing = c.db.select().from(s.dailyEntries).where(eq(s.dailyEntries.date, input.date)).get();
    const steps: string[] = [];
    let entryId: number;
    if (existing) {
      entryId = existing.id;
    } else {
      entryId = c.db.insert(s.dailyEntries).values({ date: input.date }).returning({ id: s.dailyEntries.id }).get().id;
    }

    // Sleep
    if (input.sleep) {
      const v = input.sleep;
      const row = {
        bedtime: v.bedtime ?? null,
        sleepOnset: v.sleepOnset ?? null,
        wakeTime: v.wakeTime ?? null,
        durationMin: sleepDuration(v.bedtime, v.sleepOnset, v.wakeTime),
        quality: v.quality ?? null,
        morningEnergy: v.morningEnergy ?? null,
        recovery: v.recovery ?? null,
        notes: v.notes ?? null,
      };
      c.db.delete(s.sleepRecords).where(eq(s.sleepRecords.entryId, entryId)).run();
      if (!allNull(row)) {
        c.db.insert(s.sleepRecords).values({ entryId, ...row }).run();
        steps.push("sleep");
        systems.add("health").add("recovery");
      }
    }

    if (input.activity) {
      const v = input.activity;
      const row = {
        active: v.active ?? null, activityType: v.activityType ?? null, durationMin: v.durationMin ?? null,
        enjoyment: v.enjoyment ?? null, energy: v.energy ?? null, discomfort: v.discomfort ?? null,
        recoveryNeeded: v.recoveryNeeded ?? null, regularMeals: v.regularMeals ?? null,
      };
      c.db.delete(s.activityRecords).where(eq(s.activityRecords.entryId, entryId)).run();
      if (!allNull(row)) {
        c.db.insert(s.activityRecords).values({ entryId, ...row }).run();
        steps.push("physical");
        systems.add("fitness").add("health");
      }
    }

    if (input.productivity) {
      const v = input.productivity;
      const row = {
        jobHours: v.jobHours ?? null, businessHours: v.businessHours ?? null, learningHours: v.learningHours ?? null,
        focusMin: v.focusMin ?? null, screenMin: v.screenMin ?? null, householdHours: v.householdHours ?? null,
        tasksCompleted: v.tasksCompleted ?? null, tasksPlanned: v.tasksPlanned ?? null,
        distractions: v.distractions?.length ? JSON.stringify(v.distractions) : null,
        prioritiesDone: v.prioritiesDone ?? null, usedTaskList: v.usedTaskList ?? null,
      };
      c.db.delete(s.productivityRecords).where(eq(s.productivityRecords.entryId, entryId)).run();
      if (!allNull(row)) {
        c.db.insert(s.productivityRecords).values({ entryId, ...row }).run();
        steps.push("work");
        systems.add("productivity");
        if (row.learningHours != null) systems.add("learning");
        if (row.businessHours != null) systems.add("business");
      }
    }

    if (input.finance) {
      const f = input.finance;
      // Replace this date's check-in totals; detailed manual transactions are untouched.
      c.db.delete(s.transactions).where(and(eq(s.transactions.entryId, entryId), eq(s.transactions.source, "checkin"))).run();
      const add = (amount: number | null | undefined, type: string, category: string, scope: "personal" | "business", description: string) => {
        const cents = toCents(amount ?? null);
        if (cents === null || cents <= 0) return;
        c.db.insert(s.transactions).values({
          date: input.date, amountCents: cents, type, category, scope, description, source: "checkin", entryId,
          businessId: scope === "business" ? f.businessId ?? null : null,
        }).run();
      };
      add(f.employmentIncome, "income", "employment", "personal", "Employment income (daily total)");
      add(f.personalExpenses, "expense", "general", "personal", "Personal expenses (daily total)");
      add(f.savings, "savings", "savings", "personal", "Savings contribution (daily total)");
      add(f.otherIn, "income", "other", "personal", "Other income (daily total)");
      add(f.otherOut, "expense", "other", "personal", "Other outflow (daily total)");
      add(f.businessRevenue, "income", "revenue", "business", "Business revenue (daily total)");
      add(f.businessExpenses, "expense", "other_operating", "business", "Business expenses (daily total)");
      if (!allNull({ ...f, businessId: null })) {
        steps.push("finance");
        systems.add("finance");
        if (f.businessRevenue != null || f.businessExpenses != null) systems.add("business");
      }
    }

    if (input.wellbeing) {
      const v = input.wellbeing;
      const wb = {
        mood: v.mood ?? null, stress: v.stress ?? null, motivation: v.motivation ?? null, connection: v.connection ?? null,
        satisfaction: v.satisfaction ?? null, enjoyment: v.enjoyment ?? null, meaningfulInteraction: v.meaningfulInteraction ?? null,
        relaxMin: v.relaxMin ?? null,
        stressors: v.stressors?.length ? JSON.stringify(v.stressors) : null,
        copingStrategies: v.copingStrategies?.length ? JSON.stringify(v.copingStrategies) : null,
      };
      const so = {
        socialMin: v.socialMin ?? null, conversations: v.conversations ?? null, newExperience: v.newExperience ?? null,
        commComfort: v.commComfort ?? null, activities: null as string | null, notes: null as string | null,
      };
      c.db.delete(s.wellbeingRecords).where(eq(s.wellbeingRecords.entryId, entryId)).run();
      c.db.delete(s.socialRecords).where(eq(s.socialRecords.entryId, entryId)).run();
      if (!allNull(wb)) {
        c.db.insert(s.wellbeingRecords).values({ entryId, ...wb }).run();
        systems.add("mind");
      }
      if (!allNull(so)) {
        c.db.insert(s.socialRecords).values({ entryId, ...so }).run();
        systems.add("social");
      }
      if (!allNull(wb) || !allNull(so)) steps.push("mind");
    }

    if (input.habits) {
      let any = false;
      for (const h of input.habits) {
        if (h.status === null) {
          c.db.delete(s.habitRecords).where(and(eq(s.habitRecords.habitId, h.habitId), eq(s.habitRecords.date, input.date))).run();
          continue;
        }
        any = true;
        const vals = { status: h.status, value: h.value ?? null, cravings: h.cravings ?? null, trigger: h.trigger ?? null, note: h.note ?? null };
        c.db.insert(s.habitRecords).values({ habitId: h.habitId, date: input.date, ...vals })
          .onConflictDoUpdate({ target: [s.habitRecords.habitId, s.habitRecords.date], set: vals }).run();
      }
      if (any) { steps.push("habits"); systems.add("habits"); }
    }

    if (input.reflection) {
      const v = input.reflection;
      const row = { wentWell: v.wentWell ?? null, heldBack: v.heldBack ?? null, learned: v.learned ?? null, adjustment: v.adjustment ?? null };
      const ex = c.db.select().from(s.journalEntries).where(eq(s.journalEntries.entryId, entryId)).get();
      if (ex) {
        c.db.update(s.journalEntries).set({ ...row, updatedAt: nowIso() }).where(eq(s.journalEntries.id, ex.id)).run();
      } else if (!allNull(row)) {
        c.db.insert(s.journalEntries).values({ entryId, date: input.date, ...row }).run();
      }
      if (!allNull(row)) { steps.push("reflection"); systems.add("mind"); }
    }

    if (input.metrics) {
      const defs = c.db.select().from(s.customMetrics).all();
      for (const [key, value] of Object.entries(input.metrics)) {
        const def = defs.find((d) => d.key === key);
        if (!def) continue;
        if (value === null || value === undefined) {
          c.db.delete(s.metricObservations).where(and(eq(s.metricObservations.metricId, def.id), eq(s.metricObservations.date, input.date))).run();
          continue;
        }
        if ((def.min != null && value < def.min) || (def.max != null && value > def.max)) {
          throw new Error(`${def.name}: value ${value} is outside ${def.min ?? "−∞"}–${def.max ?? "∞"}`);
        }
        c.db.insert(s.metricObservations).values({ metricId: def.id, date: input.date, value })
          .onConflictDoUpdate({ target: [s.metricObservations.metricId, s.metricObservations.date], set: { value } }).run();
        systems.add(def.category);
      }
    }

    const prevSteps = existing?.completedSteps ? (JSON.parse(existing.completedSteps) as string[]) : [];
    const merged = [...new Set([...prevSteps.filter((p) => !["sleep", "physical", "work", "finance", "mind", "habits", "reflection"].includes(p)), ...steps])];
    c.db.update(s.dailyEntries).set({ completedSteps: JSON.stringify(merged), updatedAt: nowIso() }).where(eq(s.dailyEntries.id, entryId)).run();
    c.db.delete(s.checkinDrafts).where(eq(s.checkinDrafts.date, input.date)).run();

    if (!existing) {
      c.db.insert(s.historicalEvents).values({ date: input.date, category: "checkin", title: "Nightly check-in recorded", detail: `${steps.length} sections recorded`, link: `/checkin?date=${input.date}` }).run();
    }
    return { entryId, created: !existing, systems: [...systems] };
  })();
}

export function deleteCheckin(c: Conn, date: string) {
  c.sqlite.transaction(() => {
    const e = c.db.select().from(s.dailyEntries).where(eq(s.dailyEntries.date, date)).get();
    if (!e) return;
    c.db.delete(s.habitRecords).where(eq(s.habitRecords.date, date)).run();
    c.db.delete(s.dailyEntries).where(eq(s.dailyEntries.id, e.id)).run(); // cascades to section rows & check-in transactions
  })();
}
