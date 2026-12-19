/**
 * Habit consistency.
 *
 * - A day is *scheduled* by the habit's schedule (daily, chosen weekdays, or N times per week).
 * - Consistency = (completed + 0.5 × partial) ÷ recorded applicable days. "Not applicable" days are excluded.
 *   Unrecorded days are NOT treated as missed; they lower *coverage* instead (recorded ÷ scheduled).
 * - Times-per-week habits: each full week scores min(1, completions ÷ target).
 * - Streaks are informational. Ending a streak never removes the completion history.
 */
import type { Habit, HabitRecord } from "./types";
import { addDays, eachDay, startOfWeek, weekday, type DateRange, type ISODate } from "./dates";

export function isScheduled(h: Pick<Habit, "schedule">, date: ISODate): boolean {
  if (date < h.schedule.effectiveFrom) return false;
  if (h.schedule.frequency === "weekdays") return h.schedule.weekdays.includes(weekday(date));
  return true; // daily and times_per_week are eligible every day
}

export const STATUS_SCORE: Record<string, number | null> = { done: 1, partial: 0.5, missed: 0, na: null };

export interface Consistency {
  scheduled: number;
  recorded: number;
  done: number;
  partial: number;
  missed: number;
  na: number;
  rate: number | null;
  coverage: number | null;
}

export function habitConsistency(h: Habit, records: HabitRecord[], range: DateRange): Consistency {
  const byDate = new Map(records.filter((r) => r.habitId === h.id).map((r) => [r.date, r]));
  const start = range.start > h.schedule.effectiveFrom ? range.start : h.schedule.effectiveFrom;
  const res: Consistency = { scheduled: 0, recorded: 0, done: 0, partial: 0, missed: 0, na: 0, rate: null, coverage: null };
  if (start > range.end) return res;

  if (h.schedule.frequency === "times_per_week" && h.schedule.timesPerWeek) {
    const target = h.schedule.timesPerWeek;
    let weeks = 0, score = 0;
    for (let w = startOfWeek(start); w <= range.end; w = addDays(w, 7)) {
      const days = eachDay(w > start ? w : start, addDays(w, 6) < range.end ? addDays(w, 6) : range.end);
      let done = 0, anyRec = false;
      for (const d of days) {
        const r = byDate.get(d);
        if (!r) continue;
        anyRec = true;
        res.recorded++;
        if (r.status === "done") { done++; res.done++; }
        else if (r.status === "partial") { done += 0.5; res.partial++; }
        else if (r.status === "missed") res.missed++;
        else res.na++;
      }
      res.scheduled += target;
      if (anyRec) {
        const fullWeek = days.length === 7;
        const t = fullWeek ? target : Math.max(1, Math.round((target * days.length) / 7));
        weeks++;
        score += Math.min(1, done / t);
      }
    }
    res.rate = weeks ? score / weeks : null;
    res.coverage = res.scheduled ? Math.min(1, (res.done + res.partial) / res.scheduled) : null;
    return res;
  }

  for (const d of eachDay(start, range.end)) {
    if (!isScheduled(h, d)) continue;
    res.scheduled++;
    const r = byDate.get(d);
    if (!r) continue;
    res.recorded++;
    if (r.status === "done") res.done++;
    else if (r.status === "partial") res.partial++;
    else if (r.status === "missed") res.missed++;
    else res.na++;
  }
  const applicable = res.done + res.partial + res.missed;
  res.rate = applicable ? (res.done + 0.5 * res.partial) / applicable : null;
  res.coverage = res.scheduled ? res.recorded / res.scheduled : null;
  return res;
}

/** Current and best streaks of completed scheduled days. N/A days are skipped. Today being unrecorded does not break the current streak. */
export function habitStreaks(h: Habit, records: HabitRecord[], today: ISODate) {
  const byDate = new Map(records.filter((r) => r.habitId === h.id).map((r) => [r.date, r.status]));
  const days = eachDay(h.schedule.effectiveFrom, today).filter((d) => isScheduled(h, d));
  let best = 0, run = 0;
  for (const d of days) {
    const s = byDate.get(d);
    if (s === "done") { run++; best = Math.max(best, run); }
    else if (s === "na") continue;
    else run = 0;
  }
  let current = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const s = byDate.get(days[i]);
    if (s === "done") current++;
    else if (s === "na") continue;
    else if (s === undefined && days[i] === today) continue;
    else break;
  }
  const total = [...byDate.values()].filter((s) => s === "done").length;
  return { current, best, totalCompleted: total };
}

/** Cessation progress: recognises progress over time rather than resetting to zero. */
export function cessationProgress(h: Habit, records: HabitRecord[], today: ISODate) {
  const recs = records.filter((r) => r.habitId === h.id && r.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const done = recs.filter((r) => r.status === "done").length;
  const setbacks = recs.filter((r) => r.status === "missed").length;
  const lastSetback = [...recs].reverse().find((r) => r.status === "missed")?.date ?? null;
  const cravings = recs.map((r) => r.cravings).filter((c): c is number => c != null);
  const half = Math.floor(cravings.length / 2);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const triggers = new Map<string, number>();
  for (const r of recs) if (r.trigger) for (const t of r.trigger.split(",").map((s) => s.trim()).filter(Boolean)) triggers.set(t, (triggers.get(t) ?? 0) + 1);
  return {
    successfulDays: done,
    setbacks,
    recordedDays: recs.length,
    lastSetback,
    cravingsEarlyAvg: half >= 3 ? avg(cravings.slice(0, half)) : null,
    cravingsRecentAvg: half >= 3 ? avg(cravings.slice(half)) : null,
    topTriggers: [...triggers.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
  };
}
