"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import * as s from "@/db/schema";
import { guarded } from "@/server/auth";
import { goalSchema, isoDate } from "@/lib/validation";
import { addEvent, getToday } from "@/server/repo";
import { run, fdObj } from "./util";

export async function upsertGoalAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = goalSchema.parse(fdObj(fd));
    const today = getToday(c);
    const { id, ...row } = v;
    if (id) {
      const prev = c.db.select().from(s.goals).where(eq(s.goals.id, id)).get();
      if (!prev) throw new Error("Goal not found.");
      // Adjusting a goal keeps its progress history; target/deadline changes are logged.
      if (prev.target !== row.target || prev.deadline !== row.deadline) {
        addEvent(c, today, "target", `Goal revised: ${row.name}`, `Target ${prev.target ?? "—"} → ${row.target ?? "—"}; deadline ${prev.deadline ?? "—"} → ${row.deadline ?? "—"}`, `/goals#goal-${id}`);
      }
      if (prev.status !== "completed" && row.status === "completed") addEvent(c, today, "goal", `Goal completed: ${row.name}`, null, `/goals#goal-${id}`);
      c.db.update(s.goals).set({ ...row, updatedAt: new Date().toISOString() }).where(eq(s.goals.id, id)).run();
    } else {
      const nid = c.db.insert(s.goals).values(row).returning({ id: s.goals.id }).get().id;
      addEvent(c, today, "goal", `Goal created: ${row.name}`, row.target != null ? `Target ${row.target}${row.unit ? " " + row.unit : ""}` : null, `/goals#goal-${nid}`);
    }
  }, "Goal saved.");
}

export async function setGoalStatusAction(id: number, status: "planned" | "active" | "paused" | "completed" | "archived" | "revised") {
  return run(async () => {
    const c = await guarded();
    const g = c.db.select().from(s.goals).where(eq(s.goals.id, id)).get();
    if (!g) throw new Error("Goal not found.");
    c.db.update(s.goals).set({ status, updatedAt: new Date().toISOString() }).where(eq(s.goals.id, id)).run();
    if (status === "completed") addEvent(c, getToday(c), "goal", `Goal completed: ${g.name}`, null, `/goals#goal-${id}`);
  });
}

export async function deleteGoalAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.update(s.goals).set({ parentId: null }).where(eq(s.goals.parentId, id)).run(); c.db.delete(s.goals).where(eq(s.goals.id, id)).run(); }, "Goal deleted.");
}

export async function addGoalProgressAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = z.object({ goalId: z.coerce.number().int(), date: isoDate, value: z.coerce.number(), note: z.preprocess((x) => (x === "" ? null : x), z.string().max(300).nullable()) }).parse(fdObj(fd));
    c.db.insert(s.goalProgress).values(v).run();
  }, "Progress recorded.");
}

export async function deleteGoalProgressAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.goalProgress).where(eq(s.goalProgress.id, id)).run(); });
}

export async function addMilestoneAction(fd: FormData) {
  return run(async () => {
    const c = await guarded();
    const v = z.object({ goalId: z.coerce.number().int(), title: z.string().trim().min(1).max(160), dueDate: z.preprocess((x) => (x === "" ? null : x), isoDate.nullable()), dependsOn: z.preprocess((x) => (x === "" || x == null ? null : x), z.coerce.number().int().nullable()) }).parse(fdObj(fd));
    const n = c.db.select().from(s.goalMilestones).where(eq(s.goalMilestones.goalId, v.goalId)).all().length;
    c.db.insert(s.goalMilestones).values({ ...v, sortOrder: n }).run();
  }, "Milestone added.");
}

export async function toggleMilestoneAction(id: number) {
  return run(async () => {
    const c = await guarded();
    const m = c.db.select().from(s.goalMilestones).where(eq(s.goalMilestones.id, id)).get();
    if (!m) throw new Error("Milestone not found.");
    const today = getToday(c);
    c.db.update(s.goalMilestones).set({ completedAt: m.completedAt ? null : today, isNextAction: false }).where(eq(s.goalMilestones.id, id)).run();
    if (!m.completedAt) addEvent(c, today, "milestone", `Milestone completed: ${m.title}`, null, `/goals#goal-${m.goalId}`);
  });
}

export async function setNextActionAction(id: number) {
  return run(async () => {
    const c = await guarded();
    const m = c.db.select().from(s.goalMilestones).where(eq(s.goalMilestones.id, id)).get();
    if (!m) throw new Error("Milestone not found.");
    c.db.update(s.goalMilestones).set({ isNextAction: false }).where(eq(s.goalMilestones.goalId, m.goalId)).run();
    c.db.update(s.goalMilestones).set({ isNextAction: !m.isNextAction }).where(eq(s.goalMilestones.id, id)).run();
  });
}

export async function deleteMilestoneAction(id: number) {
  return run(async () => { const c = await guarded(); c.db.delete(s.goalMilestones).where(eq(s.goalMilestones.id, id)).run(); });
}
