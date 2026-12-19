/**
 * Read layer: turns relational rows into domain objects consumed by analytics and UI.
 * Data sets are small (one person, a few thousand days), so analytics run in memory on full histories.
 */
import "server-only";
import { asc, eq } from "drizzle-orm";
import * as s from "@/db/schema";
import type { Conn } from "@/db/client";
import type { DayRecord, Habit, HabitRecord, Tx } from "@/lib/types";
import { safeJson } from "@/lib/format";
import { mergeSettings, type Settings } from "@/lib/settings";
import { todayIn } from "@/lib/dates";

export function getProfile(c: Conn) {
  const p = c.db.select().from(s.profile).where(eq(s.profile.id, 1)).get();
  return (
    p ?? {
      id: 1, name: null, ageRange: null, timeZone: "UTC", currency: "USD", onboarded: false,
      priorities: null, createdAt: "", updatedAt: "",
    }
  );
}

export function getSettings(c: Conn): Settings {
  const row = c.db.select().from(s.settings).where(eq(s.settings.key, "app")).get();
  return mergeSettings(safeJson(row?.value, {}));
}

export function getToday(c: Conn) {
  return todayIn(getProfile(c).timeZone);
}

export function loadDays(c: Conn): DayRecord[] {
  const entries = c.db.select().from(s.dailyEntries).orderBy(asc(s.dailyEntries.date)).all();
  const byEntry = <T extends { entryId: number | null }>(rows: T[]) => new Map(rows.map((r) => [r.entryId!, r]));
  const sleep = byEntry(c.db.select().from(s.sleepRecords).all());
  const act = byEntry(c.db.select().from(s.activityRecords).all());
  const prod = byEntry(c.db.select().from(s.productivityRecords).all());
  const wb = byEntry(c.db.select().from(s.wellbeingRecords).all());
  const soc = byEntry(c.db.select().from(s.socialRecords).all());
  const jr = byEntry(c.db.select().from(s.journalEntries).all());
  return entries.map((e) => {
    const sl = sleep.get(e.id);
    const a = act.get(e.id);
    const p = prod.get(e.id);
    const w = wb.get(e.id);
    const so = soc.get(e.id);
    const j = jr.get(e.id);
    return {
      date: e.date,
      entryId: e.id,
      updatedAt: e.updatedAt,
      sleep: sl
        ? { bedtime: sl.bedtime, sleepOnset: sl.sleepOnset, wakeTime: sl.wakeTime, durationMin: sl.durationMin, quality: sl.quality, morningEnergy: sl.morningEnergy, recovery: sl.recovery, notes: sl.notes }
        : null,
      activity: a
        ? { active: a.active, activityType: a.activityType, durationMin: a.durationMin, enjoyment: a.enjoyment, energy: a.energy, discomfort: a.discomfort, recoveryNeeded: a.recoveryNeeded, regularMeals: a.regularMeals as any }
        : null,
      productivity: p
        ? { jobHours: p.jobHours, businessHours: p.businessHours, learningHours: p.learningHours, focusMin: p.focusMin, screenMin: p.screenMin, householdHours: p.householdHours, tasksCompleted: p.tasksCompleted, tasksPlanned: p.tasksPlanned, distractions: safeJson(p.distractions, []), prioritiesDone: p.prioritiesDone as any, usedTaskList: p.usedTaskList }
        : null,
      wellbeing: w
        ? { mood: w.mood, stress: w.stress, motivation: w.motivation, connection: w.connection, satisfaction: w.satisfaction, enjoyment: w.enjoyment, meaningfulInteraction: w.meaningfulInteraction, relaxMin: w.relaxMin, stressors: safeJson(w.stressors, []), copingStrategies: safeJson(w.copingStrategies, []) }
        : null,
      social: so
        ? { socialMin: so.socialMin, conversations: so.conversations, newExperience: so.newExperience, commComfort: so.commComfort, activities: safeJson(so.activities, []), notes: so.notes }
        : null,
      journal: j
        ? { wentWell: j.wentWell, heldBack: j.heldBack, learned: j.learned, adjustment: j.adjustment, freeText: j.freeText, significantEvent: j.significantEvent }
        : null,
    } satisfies DayRecord;
  });
}

export function loadTransactions(c: Conn): Tx[] {
  return c.db.select().from(s.transactions).orderBy(asc(s.transactions.date), asc(s.transactions.id)).all() as Tx[];
}

export function loadHabits(c: Conn, includeArchived = false): Habit[] {
  const hs = c.db.select().from(s.habits).orderBy(asc(s.habits.sortOrder), asc(s.habits.id)).all();
  const sched = c.db.select().from(s.habitSchedules).orderBy(asc(s.habitSchedules.effectiveFrom)).all();
  return hs
    .filter((h) => includeArchived || !h.archived)
    .map((h) => {
      const sc = sched.filter((x) => x.habitId === h.id).at(-1);
      return {
        ...h,
        measurement: h.measurement as Habit["measurement"],
        options: safeJson<string[]>(h.options, []),
        schedule: {
          frequency: (sc?.frequency ?? "daily") as Habit["schedule"]["frequency"],
          weekdays: safeJson<number[]>(sc?.weekdays, []),
          timesPerWeek: sc?.timesPerWeek ?? null,
          effectiveFrom: sc?.effectiveFrom ?? h.createdAt.slice(0, 10),
        },
      };
    });
}

export function loadHabitRecords(c: Conn): HabitRecord[] {
  return c.db.select().from(s.habitRecords).orderBy(asc(s.habitRecords.date)).all().map((r) => ({
    habitId: r.habitId, date: r.date, status: r.status as HabitRecord["status"], value: r.value, cravings: r.cravings, trigger: r.trigger, note: r.note,
  }));
}

export function loadGoals(c: Conn) {
  const goals = c.db.select().from(s.goals).orderBy(asc(s.goals.id)).all();
  const ms = c.db.select().from(s.goalMilestones).orderBy(asc(s.goalMilestones.sortOrder), asc(s.goalMilestones.id)).all();
  const pr = c.db.select().from(s.goalProgress).orderBy(asc(s.goalProgress.date)).all();
  return goals.map((g) => ({
    ...g,
    relatedMetrics: safeJson<string[]>(g.relatedMetrics, []),
    milestones: ms.filter((m) => m.goalId === g.id),
    progress: pr.filter((p) => p.goalId === g.id),
  }));
}
export type GoalFull = ReturnType<typeof loadGoals>[number];

export function loadAccounts(c: Conn) {
  return {
    accounts: c.db.select().from(s.financialAccounts).all().map((a) => ({ ...a, kind: a.kind as "asset" | "liability" })),
    balances: c.db.select().from(s.accountBalances).orderBy(asc(s.accountBalances.date)).all(),
  };
}

export function loadBusinesses(c: Conn) {
  return {
    businesses: c.db.select().from(s.businesses).all().map((b) => ({ ...b, customMetrics: safeJson<{ key: string; label: string; unit: string }[]>(b.customMetrics, []) })),
    stats: c.db.select().from(s.businessDailyStats).orderBy(asc(s.businessDailyStats.date)).all(),
    milestones: c.db.select().from(s.businessMilestones).all(),
  };
}

export function loadMetrics(c: Conn) {
  return {
    metrics: c.db.select().from(s.customMetrics).all(),
    observations: c.db.select().from(s.metricObservations).orderBy(asc(s.metricObservations.date)).all(),
  };
}

export function loadExercise(c: Conn) {
  return {
    library: c.db.select().from(s.exerciseLibrary).orderBy(asc(s.exerciseLibrary.name)).all(),
    sessions: c.db.select().from(s.exerciseSessions).orderBy(asc(s.exerciseSessions.date)).all(),
    sets: c.db.select().from(s.exerciseSets).all(),
  };
}

export function loadEvents(c: Conn) {
  return c.db.select().from(s.historicalEvents).orderBy(asc(s.historicalEvents.date), asc(s.historicalEvents.id)).all();
}

export function addEvent(c: Conn, date: string, category: string, title: string, detail?: string | null, link?: string | null, auto = true) {
  c.db.insert(s.historicalEvents).values({ date, category, title, detail: detail ?? null, link: link ?? null, auto }).run();
}
