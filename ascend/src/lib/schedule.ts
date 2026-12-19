import type { DateKey, Recurrence, Schedule, Task, Tracker, TrackerVersion } from '../db/types';
import { addDays, diffDays, fromKey, weekday, WEEKDAYS } from './date';

/** The tracker definition in force on a date. Dates before the first version use the first version. */
export function versionOn(t: Tracker, date: DateKey): TrackerVersion {
  let v = t.versions[0];
  for (const x of t.versions) if (x.from <= date) v = x;
  return v;
}
export const currentVersion = (t: Tracker) => t.versions[t.versions.length - 1];
export const trackerStart = (t: Tracker) => t.versions[0].from;

export function isScheduled(s: Schedule, date: DateKey): boolean {
  switch (s.type) {
    case 'daily':
      return true;
    case 'weekdays':
      return s.days.includes(weekday(date));
    case 'interval': {
      const d = diffDays(s.anchor, date);
      return d >= 0 && d % Math.max(1, s.every) === 0;
    }
    default:
      return false;
  }
}

export function scheduleLabel(s: Schedule): string {
  switch (s.type) {
    case 'daily':
      return 'Every day';
    case 'weekdays':
      if (s.days.length === 7) return 'Every day';
      if (s.days.length === 5 && [1, 2, 3, 4, 5].every((d) => s.days.includes(d))) return 'Weekdays';
      return [...s.days].sort().map((d) => WEEKDAYS[d]).join(', ') || 'No days';
    case 'interval':
      return s.every === 1 ? 'Every day' : `Every ${s.every} days`;
    default:
      return 'Unscheduled';
  }
}

/** The recurrence in force on a date, or null when the task does not recur then. */
export function ruleOn(task: Task, date: DateKey): Task['rules'][number] | null {
  let r: Task['rules'][number] | null = null;
  for (const x of task.rules) if (x.from <= date) r = x;
  if (!r) return null;
  if (r.until && date > r.until) return null;
  return r;
}

export function recurs(rule: Recurrence, from: DateKey, date: DateKey): boolean {
  const d = diffDays(from, date);
  if (d < 0) return false;
  switch (rule.type) {
    case 'daily':
      return true;
    case 'weekdays':
      return rule.days.includes(weekday(date));
    case 'weekly':
      return weekday(date) === rule.day;
    case 'interval': {
      const every = Math.max(1, rule.every);
      if (rule.unit === 'day') return d % every === 0;
      if (rule.unit === 'week') return d % (7 * every) === 0;
      const a = fromKey(from);
      const b = fromKey(date);
      const months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
      if (months % every !== 0) return false;
      const last = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate();
      return b.getDate() === Math.min(a.getDate(), last);
    }
  }
}

/** Whether a task has an occurrence originally scheduled on this date. */
export function taskOccursOn(task: Task, date: DateKey): boolean {
  if (task.kind === 'once') return task.dueDate === date;
  const r = ruleOn(task, date);
  return !!r && recurs(r.rule, r.from, date);
}

export function nextOccurrence(task: Task, after: DateKey, horizon = 400): DateKey | null {
  for (let i = 1; i <= horizon; i++) {
    const d = addDays(after, i);
    if (taskOccursOn(task, d)) return d;
  }
  return null;
}

export function recurrenceLabel(r: Recurrence): string {
  switch (r.type) {
    case 'daily':
      return 'Daily';
    case 'weekdays':
      return [...r.days].sort().map((d) => WEEKDAYS[d]).join(', ');
    case 'weekly':
      return `Weekly on ${WEEKDAYS[r.day]}`;
    case 'interval':
      return `Every ${r.every} ${r.unit}${r.every === 1 ? '' : 's'}`;
  }
}
