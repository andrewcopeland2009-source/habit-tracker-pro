import { addOnce, db } from '../db/db';
import type { Category, DateKey, Entry, Task, TaskEvent, Tracker, TrackerVersion } from '../db/types';
import { todayKey } from './date';
import { nowIso, uid } from './id';
import { versionOn } from './schedule';

/** Builds a timestamp for a log on a chosen local date: now if today, otherwise midday or the given time. */
export function tsFor(date: DateKey, time?: string): string {
  if (!time && date === todayKey()) return nowIso();
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = (time || '12:00').split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm).toISOString();
}

export function newEntry(tracker: Tracker, date: DateKey, value: number, extra: Partial<Entry> = {}): Entry {
  return { id: uid(), trackerId: tracker.id, date, ts: tsFor(date), value, status: 'done', createdAt: nowIso(), ...extra };
}

/** Adds an entry and returns an undo function, or null if it was a duplicate submission. */
export async function addEntry(e: Entry): Promise<(() => Promise<void>) | null> {
  const ok = await addOnce(db.entries, e);
  return ok ? () => db.entries.delete(e.id) : null;
}

/** Yes/no trackers: toggles today's completion. */
export async function toggleCheck(t: Tracker, date: DateKey) {
  const existing = await db.entries.where('[trackerId+date]').equals([t.id, date]).toArray();
  const done = existing.filter((e) => e.status === 'done' && e.value > 0);
  if (done.length) {
    await db.entries.bulkDelete(done.map((e) => e.id));
    return { done: false, undo: () => db.entries.bulkAdd(done).then(() => undefined) };
  }
  const excused = existing.filter((e) => e.status === 'excused');
  const e = newEntry(t, date, 1);
  await db.transaction('rw', db.entries, async () => {
    await db.entries.bulkDelete(excused.map((x) => x.id));
    await db.entries.add(e);
  });
  return { done: true, undo: () => db.entries.delete(e.id) };
}

export async function toggleStep(t: Tracker, stepId: string, date: DateKey, extra: Partial<Entry> = {}) {
  const existing = (await db.entries.where('[trackerId+date]').equals([t.id, date]).toArray()).filter((e) => e.stepId === stepId && e.status === 'done');
  if (existing.length) {
    await db.entries.bulkDelete(existing.map((e) => e.id));
    return { done: false, undo: () => db.entries.bulkAdd(existing).then(() => undefined) };
  }
  const e = newEntry(t, date, 1, { stepId, ...extra });
  await db.entries.add(e);
  return { done: true, undo: () => db.entries.delete(e.id) };
}

/** Excusing removes the item from that day's score without recording a failure. */
export async function setExcused(t: Tracker, date: DateKey, excused: boolean) {
  const list = await db.entries.where('[trackerId+date]').equals([t.id, date]).toArray();
  const ex = list.filter((e) => e.status === 'excused');
  if (!excused) return db.entries.bulkDelete(ex.map((e) => e.id));
  if (ex.length) return;
  await db.entries.add({ ...newEntry(t, date, 0), status: 'excused', note: 'Excused' });
}

/**
 * Saves a tracker definition. Changes to target, unit or schedule create a new version that applies
 * from `effective` onward, so earlier days keep the definition they were recorded under.
 */
export async function saveTracker(next: Tracker, def: Omit<TrackerVersion, 'from'>, effective: DateKey, migrate?: { factor: number } | null) {
  await db.transaction('rw', db.trackers, db.entries, async () => {
    const prev = await db.trackers.get(next.id);
    let versions: TrackerVersion[];
    if (!prev) versions = [{ ...def, from: effective }];
    else {
      const cur = versionOn(prev, effective);
      const same = cur.unit === def.unit && cur.target === def.target && cur.targetPeriod === def.targetPeriod && JSON.stringify(cur.schedule) === JSON.stringify(def.schedule);
      versions = prev.versions;
      if (!same) {
        const kept = prev.versions.filter((v) => v.from < effective);
        versions = [...(kept.length ? kept : []), { ...def, from: kept.length ? effective : prev.versions[0].from }];
      }
      if (migrate && migrate.factor !== 1 && isFinite(migrate.factor) && migrate.factor > 0) {
        // Explicit unit migration: rescale every past entry and every version to the new unit.
        await db.entries.where('trackerId').equals(next.id).modify((e) => {
          if (e.status === 'done' && !e.stepId) e.value = e.value * migrate.factor;
        });
        versions = versions.map((v) => ({ ...v, unit: def.unit, target: v.target === null ? null : v.target * migrate.factor }));
      }
    }
    await db.trackers.put({ ...next, versions });
  });
}

export async function reorder(table: 'categories' | 'trackers' | 'tasks', ids: string[]) {
  const t = db[table] as unknown as { update: (id: string, c: { order: number }) => Promise<number> };
  await db.transaction('rw', db[table], async () => {
    for (let i = 0; i < ids.length; i++) await t.update(ids[i], { order: i });
  });
}

/**
 * Removes a category after moving everything it holds (subcategories, trackers, tasks, goals) to
 * another category. No tracker, task, goal or log entry is deleted.
 */
export async function deleteCategoryMoving(cat: Category, targetId: string) {
  await db.transaction('rw', db.categories, db.trackers, db.tasks, db.goals, async () => {
    await db.categories.where('parentId').equals(cat.id).modify({ parentId: targetId });
    await db.trackers.where('categoryId').equals(cat.id).modify({ categoryId: targetId });
    await db.tasks.where('categoryId').equals(cat.id).modify({ categoryId: targetId });
    await db.goals.where('categoryId').equals(cat.id).modify({ categoryId: targetId });
    await db.categories.delete(cat.id);
  });
}

/* ---------------------------------------------------------------- tasks */

async function eventFor(taskId: string, date: DateKey): Promise<TaskEvent | undefined> {
  return db.taskEvents.where('[taskId+date]').equals([taskId, date]).first();
}

/**
 * Completes or reopens a task occurrence. `date` is the original occurrence date; `shownOn` is where it
 * appears (different when it was moved). Moved recurring occurrences are completed by an event on the new date.
 */
export async function setTaskDone(task: Task, date: DateKey, shownOn: DateKey, done: boolean) {
  if (task.kind === 'once') {
    await db.tasks.update(task.id, { completedAt: done ? nowIso() : null });
    return;
  }
  const key = shownOn !== date ? shownOn : date;
  const ev = await eventFor(task.id, key);
  if (done) {
    if (ev) await db.taskEvents.update(ev.id, { status: 'done', ts: nowIso(), movedTo: undefined });
    else await db.taskEvents.add({ id: uid(), taskId: task.id, date: key, status: 'done', ts: nowIso() });
  } else if (ev && ev.status === 'done') await db.taskEvents.delete(ev.id);
}

export async function skipOccurrence(task: Task, date: DateKey, skip: boolean) {
  const ev = await eventFor(task.id, date);
  if (skip) {
    if (ev) await db.taskEvents.update(ev.id, { status: 'skipped', ts: nowIso() });
    else await db.taskEvents.add({ id: uid(), taskId: task.id, date, status: 'skipped', ts: nowIso() });
  } else if (ev?.status === 'skipped') await db.taskEvents.delete(ev.id);
}

/** Reschedules one occurrence. One-time tasks change due date; recurring ones record a move so history stays intact. */
export async function rescheduleOccurrence(task: Task, date: DateKey, to: DateKey) {
  if (task.kind === 'once') {
    await db.tasks.update(task.id, { dueDate: to });
    return;
  }
  const ev = await eventFor(task.id, date);
  if (ev) await db.taskEvents.update(ev.id, { status: 'moved', movedTo: to, ts: nowIso() });
  else await db.taskEvents.add({ id: uid(), taskId: task.id, date, status: 'moved', movedTo: to, ts: nowIso() });
}
