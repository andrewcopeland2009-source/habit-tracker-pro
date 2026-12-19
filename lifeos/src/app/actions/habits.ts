"use server";
import { and, eq, desc } from "drizzle-orm";
import { z } from "zod";
import * as s from "@/db/schema";
import { guarded } from "@/server/auth";
import { habitSchema, isoDate } from "@/lib/validation";
import { addEvent, getToday } from "@/server/repo";
import { run, fdObj } from "./util";

export async function upsertHabitAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = habitSchema.parse(fdObj(fd));
    const today = getToday(c);
    const row = { name: v.name, description: v.description, category: v.category, measurement: v.measurement, unit: v.unit, target: v.target, options: v.options.length ? JSON.stringify(v.options) : null, cessation: v.cessation, reminderTime: v.reminderTime };
    const sched = { frequency: v.frequency, weekdays: v.frequency === "weekdays" ? JSON.stringify(v.weekdays) : null, timesPerWeek: v.frequency === "times_per_week" ? v.timesPerWeek ?? 3 : null };
    if (v.frequency === "weekdays" && !v.weekdays.length) throw new Error("Choose at least one weekday.");
    c.sqlite.transaction(() => {
      if (v.id) {
        c.db.update(s.habits).set(row).where(eq(s.habits.id, v.id)).run();
        const cur = c.db.select().from(s.habitSchedules).where(eq(s.habitSchedules.habitId, v.id)).orderBy(desc(s.habitSchedules.effectiveFrom)).get();
        const changed = !cur || cur.frequency !== sched.frequency || cur.weekdays !== sched.weekdays || cur.timesPerWeek !== sched.timesPerWeek;
        // Schedule changes apply from today forward so past consistency is evaluated against the schedule in force then.
        if (changed) {
          if (cur && cur.effectiveFrom === today) c.db.update(s.habitSchedules).set(sched).where(eq(s.habitSchedules.id, cur.id)).run();
          else c.db.insert(s.habitSchedules).values({ habitId: v.id, ...sched, effectiveFrom: today }).run();
          addEvent(c, today, "habit", `Habit schedule changed: ${v.name}`, `${sched.frequency}`, "/habits");
        }
      } else {
        const id = c.db.insert(s.habits).values(row).returning({ id: s.habits.id }).get().id;
        c.db.insert(s.habitSchedules).values({ habitId: id, ...sched, effectiveFrom: today }).run();
        addEvent(c, today, "habit", `Habit created: ${v.name}`, null, "/habits");
      }
    })();
  }, "Habit saved.");
}

export async function archiveHabitAction(id: number, archived: boolean) {
  return run(async () => { const c = await guarded(); c.db.update(s.habits).set({ archived }).where(eq(s.habits.id, id)).run(); }, archived ? "Habit archived — history kept." : "Habit restored.");
}

export async function deleteHabitAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.habits).where(eq(s.habits.id, id)).run(); }, "Habit and its records deleted.");
}

export async function recordHabitAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const blank = (v: unknown) => (v === "" || v === undefined ? null : v);
    const v = z.object({
      habitId: z.coerce.number().int(), date: isoDate, status: z.preprocess(blank, z.enum(["done", "partial", "missed", "na"]).nullable()),
      value: z.preprocess(blank, z.coerce.number().nullable()), cravings: z.preprocess(blank, z.coerce.number().int().min(0).max(10).nullable()),
      trigger: z.preprocess(blank, z.string().max(200).nullable()), note: z.preprocess(blank, z.string().max(500).nullable()),
    }).parse(fdObj(fd));
    if (v.status === null) { c.db.delete(s.habitRecords).where(and(eq(s.habitRecords.habitId, v.habitId), eq(s.habitRecords.date, v.date))).run(); return; }
    const set = { status: v.status, value: v.value, cravings: v.cravings, trigger: v.trigger, note: v.note };
    c.db.insert(s.habitRecords).values({ habitId: v.habitId, date: v.date, ...set }).onConflictDoUpdate({ target: [s.habitRecords.habitId, s.habitRecords.date], set }).run();
  });
}
