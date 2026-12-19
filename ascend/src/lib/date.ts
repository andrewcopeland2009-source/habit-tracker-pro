import type { DateKey } from '../db/types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date key. Never derived from UTC. */
export function toKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function fromKey(k: DateKey): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d, 12); // noon avoids DST edges
}
export const todayKey = () => toKey(new Date());
export const nowTime = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export function addDays(k: DateKey, n: number): DateKey {
  const d = fromKey(k);
  d.setDate(d.getDate() + n);
  return toKey(d);
}
export function addMonths(k: DateKey, n: number): DateKey {
  const d = fromKey(k);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toKey(d);
}
/** Whole calendar days from a to b. */
export function diffDays(a: DateKey, b: DateKey): number {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}
export const weekday = (k: DateKey) => fromKey(k).getDay();
export function startOfWeek(k: DateKey, weekStart: 0 | 1): DateKey {
  const wd = weekday(k);
  return addDays(k, -((wd - weekStart + 7) % 7));
}
export const startOfMonth = (k: DateKey) => k.slice(0, 8) + '01';
export const endOfMonth = (k: DateKey) => addDays(addMonths(startOfMonth(k), 1), -1);
export const startOfYear = (k: DateKey) => k.slice(0, 4) + '-01-01';
export const daysInMonth = (k: DateKey) => Number(endOfMonth(k).slice(8));

export function range(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}
export const inRange = (k: DateKey, from: DateKey, to: DateKey) => k >= from && k <= to;

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, o);
const fLong = fmt({ weekday: 'long', month: 'long', day: 'numeric' });
const fShort = fmt({ month: 'short', day: 'numeric' });
const fShortY = fmt({ month: 'short', day: 'numeric', year: 'numeric' });
const fMonth = fmt({ month: 'long', year: 'numeric' });
const fMonthS = fmt({ month: 'short' });
const fWd = fmt({ weekday: 'short' });

export const longDate = (k: DateKey) => fLong.format(fromKey(k));
export const shortDate = (k: DateKey) =>
  k.slice(0, 4) === todayKey().slice(0, 4) ? fShort.format(fromKey(k)) : fShortY.format(fromKey(k));
export const monthLabel = (k: DateKey) => fMonth.format(fromKey(k));
export const monthShort = (k: DateKey) => fMonthS.format(fromKey(k));
export const weekdayShort = (k: DateKey) => fWd.format(fromKey(k));
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function relativeDay(k: DateKey): string {
  const d = diffDays(todayKey(), k);
  if (d === 0) return 'Today';
  if (d === -1) return 'Yesterday';
  if (d === 1) return 'Tomorrow';
  return shortDate(k);
}

export function timeLabel(t: string): string {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const d = new Date(2000, 0, 1, h, m);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export const isValidKey = (k: unknown): k is DateKey =>
  typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && toKey(fromKey(k)) === k;
