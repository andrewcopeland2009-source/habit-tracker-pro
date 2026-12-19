/**
 * Calendar-date utilities. All daily records use `YYYY-MM-DD` strings in the user's time zone.
 * Arithmetic is done on UTC-anchored calendar dates so DST transitions can never shift a day.
 */
export type ISODate = string;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isISODate(s: unknown): s is ISODate {
  if (typeof s !== "string" || !DATE_RE.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function toUTC(date: ISODate): Date {
  return new Date(date + "T00:00:00Z");
}

export function fromUTC(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function addDays(date: ISODate, n: number): ISODate {
  const d = toUTC(date);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUTC(d);
}

export function addMonths(date: ISODate, n: number): ISODate {
  const d = toUTC(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return fromUTC(d);
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toUTC(a).getTime() - toUTC(b).getTime()) / 86400000);
}

export function weekday(date: ISODate): number {
  return toUTC(date).getUTCDay();
}

/** Today's calendar date in an IANA time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): ISODate {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return `${get("year")}-${get("month")}-${get("day")}`;
  } catch {
    return fromUTC(now);
  }
}

export function eachDay(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = [];
  if (start > end) return out;
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

export function startOfMonth(date: ISODate): ISODate {
  return date.slice(0, 8) + "01";
}

export function endOfMonth(date: ISODate): ISODate {
  const d = toUTC(startOfMonth(date));
  return fromUTC(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
}

/** Monday-based week start. */
/** Week start preference (Settings → Preferences). Monday by default. */
let WEEK_STARTS_MONDAY = true;
export function setWeekStart(monday: boolean) { WEEK_STARTS_MONDAY = monday; }

export function startOfWeek(date: ISODate): ISODate {
  const wd = weekday(date);
  if (!WEEK_STARTS_MONDAY) return addDays(date, -wd);
  return addDays(date, wd === 0 ? -6 : 1 - wd);
}

export function monthKey(date: ISODate): string {
  return date.slice(0, 7);
}

export const RANGE_PRESETS = [
  { key: "7d", label: "7D", days: 7 },
  { key: "14d", label: "14D", days: 14 },
  { key: "30d", label: "30D", days: 30 },
  { key: "90d", label: "90D", days: 90 },
  { key: "180d", label: "180D", days: 180 },
  { key: "1y", label: "1Y", days: 365 },
  { key: "all", label: "ALL", days: null },
] as const;
export type RangeKey = (typeof RANGE_PRESETS)[number]["key"] | "custom";

export interface DateRange {
  start: ISODate;
  end: ISODate;
}

/**
 * Resolve a range preset relative to `today`. "7d" means the 7 calendar days ending today (inclusive).
 * For "all", `earliest` is used (falls back to today).
 */
export function resolveRange(
  key: RangeKey,
  today: ISODate,
  earliest?: ISODate | null,
  custom?: Partial<DateRange>,
): DateRange {
  if (key === "custom" && custom?.start && custom?.end && isISODate(custom.start) && isISODate(custom.end)) {
    return custom.start <= custom.end
      ? { start: custom.start, end: custom.end }
      : { start: custom.end, end: custom.start };
  }
  const preset = RANGE_PRESETS.find((p) => p.key === key);
  if (!preset || preset.days === null) return { start: earliest && earliest < today ? earliest : today, end: today };
  return { start: addDays(today, -(preset.days - 1)), end: today };
}

/** The equally long period immediately preceding a range. */
export function previousRange(r: DateRange): DateRange {
  const len = diffDays(r.end, r.start) + 1;
  return { start: addDays(r.start, -len), end: addDays(r.start, -1) };
}

export function inRange(date: ISODate, r: DateRange): boolean {
  return date >= r.start && date <= r.end;
}
