/** Helpers for "last N days" windows over day records. */
import type { DayRecord } from "@/lib/types";
import { addDays, type ISODate } from "@/lib/dates";
import { mean, valid } from "@/lib/stats";

export function lastDays(days: DayRecord[], end: ISODate, n: number, offset = 0): DayRecord[] {
  const e = addDays(end, -offset);
  const s = addDays(e, -(n - 1));
  return days.filter((d) => d.date >= s && d.date <= e);
}

export function avgOf(days: DayRecord[], get: (d: DayRecord) => number | null | undefined) {
  const xs = days.map(get);
  return { value: mean(xs), n: valid(xs).length };
}
