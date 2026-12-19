import type {
  Book, Category, DateKey, Entry, Goal, Investment, InvestmentEvent, Journal, ProfitEntry, RecurringTemplate,
  Settings, Task, TaskEvent, Tracker, Transaction, Workout,
} from '../db/types';
import { addDays, addMonths, diffDays, endOfMonth, startOfMonth, startOfWeek, todayKey } from './date';
import { currentVersion, isScheduled, taskOccursOn, trackerStart, versionOn } from './schedule';

export interface Data {
  categories: Category[];
  trackers: Tracker[];
  entries: Entry[];
  tasks: Task[];
  taskEvents: TaskEvent[];
  goals: Goal[];
  profit: ProfitEntry[];
  transactions: Transaction[];
  recurring: RecurringTemplate[];
  investments: Investment[];
  investmentEvents: InvestmentEvent[];
  books: Book[];
  workouts: Workout[];
  journal: Journal[];
  settings: Settings;
  idx: Indexes;
}

export interface Indexes {
  entries: Map<string, Map<DateKey, Entry[]>>; // trackerId -> date -> entries
  workouts: Map<DateKey, Workout[]>;
  profit: Map<DateKey, ProfitEntry[]>;
  tx: Map<DateKey, Transaction[]>;
  invEvents: Map<DateKey, InvestmentEvent[]>;
  taskEvents: Map<string, Map<DateKey, TaskEvent>>; // taskId -> original date -> event
  movedIn: Map<DateKey, TaskEvent[]>;
  journal: Map<DateKey, Journal>;
  tracker: Map<string, Tracker>;
  category: Map<string, Category>;
  task: Map<string, Task>;
}

function group<T>(arr: T[], key: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of arr) {
    const k = key(x);
    const a = m.get(k);
    if (a) a.push(x);
    else m.set(k, [x]);
  }
  return m;
}

export function buildIndexes(d: Omit<Data, 'idx'>): Indexes {
  const entries = new Map<string, Map<DateKey, Entry[]>>();
  for (const e of d.entries) {
    let m = entries.get(e.trackerId);
    if (!m) entries.set(e.trackerId, (m = new Map()));
    const a = m.get(e.date);
    if (a) a.push(e);
    else m.set(e.date, [e]);
  }
  const taskEvents = new Map<string, Map<DateKey, TaskEvent>>();
  const movedIn = new Map<DateKey, TaskEvent[]>();
  for (const ev of d.taskEvents) {
    let m = taskEvents.get(ev.taskId);
    if (!m) taskEvents.set(ev.taskId, (m = new Map()));
    m.set(ev.date, ev);
    if (ev.status === 'moved' && ev.movedTo) {
      const a = movedIn.get(ev.movedTo);
      if (a) a.push(ev);
      else movedIn.set(ev.movedTo, [ev]);
    }
  }
  return {
    entries,
    workouts: group(d.workouts, (w) => w.date),
    profit: group(d.profit, (p) => p.date),
    tx: group(d.transactions, (t) => t.date),
    invEvents: group(d.investmentEvents, (e) => e.date),
    taskEvents,
    movedIn,
    journal: new Map(d.journal.map((j) => [j.date, j])),
    tracker: new Map(d.trackers.map((t) => [t.id, t])),
    category: new Map(d.categories.map((c) => [c.id, c])),
    task: new Map(d.tasks.map((t) => [t.id, t])),
  };
}

/* ------------------------------------------------------------------ finance */

export const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);

export function manualProfitOn(d: Data, date: DateKey, basis: 'all' | 'pre' | 'post' = 'all'): number | null {
  const list = d.idx.profit.get(date);
  if (!list?.length) return null;
  const f = basis === 'all' ? list : list.filter((p) => p.taxBasis === basis);
  return f.length ? sum(f.map((p) => p.amount)) : null;
}

/** Business revenue minus business expenses, from cash-flow records. An alternative view, never added to manual profit. */
export function calculatedProfitOn(d: Data, date: DateKey): number | null {
  const list = d.idx.tx.get(date)?.filter((t) => t.scope === 'business');
  if (!list?.length) return null;
  return sum(list.map((t) => (t.type === 'income' ? t.amount : -t.amount)));
}

export function profitOn(d: Data, date: DateKey, basis: 'all' | 'pre' | 'post' = 'all'): number | null {
  return d.settings.profitMode === 'calculated' ? calculatedProfitOn(d, date) : manualProfitOn(d, date, basis);
}

export function profitBetween(d: Data, from: DateKey, to: DateKey, basis: 'all' | 'pre' | 'post' = 'all'): number {
  if (d.settings.profitMode === 'calculated')
    return sum(d.transactions.filter((t) => t.scope === 'business' && t.date >= from && t.date <= to).map((t) => (t.type === 'income' ? t.amount : -t.amount)));
  return sum(d.profit.filter((p) => p.date >= from && p.date <= to && (basis === 'all' || p.taxBasis === basis)).map((p) => p.amount));
}

export function txOn(d: Data, date: DateKey, type: 'income' | 'expense'): number | null {
  const list = d.idx.tx.get(date)?.filter((t) => t.type === type);
  return list?.length ? sum(list.map((t) => t.amount)) : null;
}
export function txBetween(d: Data, from: DateKey, to: DateKey, type: 'income' | 'expense', pred?: (t: Transaction) => boolean): number {
  return sum(d.transactions.filter((t) => t.type === type && t.date >= from && t.date <= to && (!pred || pred(t))).map((t) => t.amount));
}
export function contributionsOn(d: Data, date: DateKey): number | null {
  const list = d.idx.invEvents.get(date)?.filter((e) => e.type === 'contribution');
  return list?.length ? sum(list.map((e) => e.amount)) : null;
}
export function contributionsBetween(d: Data, from: DateKey, to: DateKey, onlyUnlinked = false): number {
  return sum(
    d.investmentEvents
      .filter((e) => e.type === 'contribution' && e.date >= from && e.date <= to && (!onlyUnlinked || !e.linkedTxId))
      .map((e) => e.amount),
  );
}

export interface HoldingStats {
  contributed: number;
  withdrawn: number;
  returns: number;
  valuation: { amount: number; date: DateKey } | null;
  netInvested: number;
  unrealized: number | null;
  realized: number | null;
  roi: number | null;
}

/**
 * Per-holding figures from recorded events only. Unrealized gain needs a recorded valuation;
 * realized results are only stated for closed holdings. Nothing is estimated.
 */
export function holdingStats(inv: Investment, events: InvestmentEvent[]): HoldingStats {
  const ev = events.filter((e) => e.investmentId === inv.id);
  const contributed = sum(ev.filter((e) => e.type === 'contribution').map((e) => e.amount));
  const withdrawn = sum(ev.filter((e) => e.type === 'withdrawal').map((e) => e.amount));
  const returns = sum(ev.filter((e) => e.type === 'return').map((e) => e.amount));
  const vals = ev.filter((e) => e.type === 'valuation').sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt < b.createdAt ? -1 : 1));
  const last = vals[vals.length - 1];
  const valuation = last ? { amount: last.amount, date: last.date } : null;
  const netInvested = contributed - withdrawn;
  let unrealized: number | null = null;
  let realized: number | null = null;
  let roi: number | null = null;
  if (inv.closed) {
    realized = withdrawn + returns - contributed;
    roi = contributed > 0 ? realized / contributed : null;
  } else if (valuation) {
    unrealized = valuation.amount - netInvested;
    roi = contributed > 0 ? (valuation.amount + withdrawn + returns - contributed) / contributed : null;
  }
  return { contributed, withdrawn, returns, valuation, netInvested, unrealized, realized, roi };
}

/** Dates a recurring template falls on within [from, to]. */
export function recurringDates(r: RecurringTemplate, from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  let k = r.anchor;
  let i = 0;
  const step = (n: number): DateKey =>
    r.cadence === 'weekly' ? addDays(r.anchor, 7 * n) : r.cadence === 'biweekly' ? addDays(r.anchor, 14 * n) : r.cadence === 'monthly' ? addMonths(r.anchor, n) : addMonths(r.anchor, 12 * n);
  // Skip ahead cheaply for old anchors.
  if (from > r.anchor) {
    const days = diffDays(r.anchor, from);
    i = Math.max(0, Math.floor(r.cadence === 'weekly' ? days / 7 : r.cadence === 'biweekly' ? days / 14 : r.cadence === 'monthly' ? days / 31 : days / 366) - 1);
  }
  for (k = step(i); k <= to && i < 2000; k = step(++i)) if (k >= from) out.push(k);
  return out;
}

export function plannedFundingBetween(s: Settings, from: DateKey, to: DateKey): { count: number; total: number } {
  const p = s.plannedFunding;
  if (!p.amount || p.everyDays < 1) return { count: 0, total: 0 };
  let count = 0;
  for (let k = from; k <= to; k = addDays(k, 1)) {
    const dd = diffDays(p.anchor, k);
    if (dd >= 0 && dd % p.everyDays === 0) count++;
  }
  return { count, total: count * p.amount };
}

/* ------------------------------------------------------------------ trackers */

export type DayStatus = 'none' | 'zero' | 'partial' | 'done' | 'excused';

export interface DayValue {
  value: number | null; // null = nothing recorded
  status: DayStatus;
  progress: number; // 0..1 toward the day's target or completion
  entries: Entry[];
}

const EMPTY: DayValue = { value: null, status: 'none', progress: 0, entries: [] };

export function aggregate(values: number[], agg: Tracker['aggregation'], latest?: number): number {
  if (!values.length) return 0;
  switch (agg) {
    case 'sum':
      return sum(values);
    case 'average':
      return sum(values) / values.length;
    case 'latest':
      return latest ?? values[values.length - 1];
    case 'count':
      return values.length;
  }
}

/** Active checklist steps. */
export const activeSteps = (t: Tracker) => (t.steps ?? []).filter((s) => !s.archived);

export function trackerDay(d: Data, t: Tracker, date: DateKey): DayValue {
  const entries = d.idx.entries.get(t.id)?.get(date) ?? [];
  const excused = entries.some((e) => e.status === 'excused');
  const real = entries.filter((e) => e.status === 'done');
  const ver = versionOn(t, date);
  const finish = (value: number | null, progress: number, hasRecord: boolean): DayValue => {
    if (!hasRecord) return excused ? { ...EMPTY, status: 'excused', entries } : { ...EMPTY, entries };
    const status: DayStatus = progress >= 1 ? 'done' : value === 0 ? 'zero' : 'partial';
    return { value, status, progress: Math.max(0, Math.min(1, progress)), entries };
  };

  switch (t.system) {
    case 'profit': {
      const v = profitOn(d, date);
      return v === null ? EMPTY : { value: v, status: 'done', progress: 1, entries: [] };
    }
    case 'income':
    case 'expense': {
      const v = txOn(d, date, t.system);
      return v === null ? EMPTY : { value: v, status: 'done', progress: 1, entries: [] };
    }
    case 'investment': {
      const v = contributionsOn(d, date);
      return v === null ? EMPTY : { value: v, status: 'done', progress: 1, entries: [] };
    }
    case 'workout': {
      const w = d.idx.workouts.get(date) ?? [];
      if (!w.length) return excused ? { ...EMPTY, status: 'excused', entries } : EMPTY;
      return { value: w.length, status: 'done', progress: 1, entries };
    }
  }

  if (t.kind === 'checklist') {
    const steps = activeSteps(t);
    const done = new Set(real.filter((e) => e.value > 0 && e.stepId).map((e) => e.stepId));
    const n = steps.filter((s) => done.has(s.id)).length;
    return finish(n, steps.length ? n / steps.length : 0, real.length > 0);
  }
  if (t.kind === 'check') {
    const v = real.some((e) => e.value > 0) ? 1 : 0;
    return finish(v, v, real.length > 0);
  }
  if (!real.length) return finish(null, 0, false);
  const sorted = [...real].sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const value = aggregate(sorted.map((e) => e.value), t.aggregation);
  const target = ver.targetPeriod === 'day' ? ver.target : null;
  const progress = target ? value / target : value > 0 ? 1 : 0;
  return finish(value, progress, true);
}

/** Aggregate over a date range (week targets, analytics). */
export function trackerRangeValue(d: Data, t: Tracker, from: DateKey, to: DateKey): number | null {
  if (t.system === 'profit') return profitBetween(d, from, to);
  if (t.system === 'income' || t.system === 'expense') return txBetween(d, from, to, t.system);
  if (t.system === 'investment') return contributionsBetween(d, from, to);
  if (t.system === 'workout') return d.workouts.filter((w) => w.date >= from && w.date <= to && w.type !== 'rest').length;
  const vals: number[] = [];
  let any = false;
  for (let k = from; k <= to; k = addDays(k, 1)) {
    const dv = trackerDay(d, t, k);
    if (dv.value !== null) {
      any = true;
      vals.push(dv.value);
    }
  }
  if (!any) return null;
  return t.aggregation === 'average' || t.aggregation === 'latest' ? (t.aggregation === 'latest' ? vals[vals.length - 1] : sum(vals) / vals.length) : sum(vals);
}

export function weekProgress(d: Data, t: Tracker, date: DateKey) {
  const ver = versionOn(t, date);
  const from = startOfWeek(date, d.settings.weekStart);
  const to = addDays(from, 6);
  const value = trackerRangeValue(d, t, from, to) ?? 0;
  return { value, target: ver.targetPeriod === 'week' ? ver.target : null };
}

/** True when the tracker is expected on this date (started, scheduled, daily-target based). */
export function trackerEligible(t: Tracker, date: DateKey, d: Data): boolean {
  if (t.archived) return false;
  if (!moduleEnabledFor(t, d.settings)) return false;
  const v = versionOn(t, date);
  if (v.targetPeriod === 'week') return false;
  if (date < trackerStart(t)) return false;
  return isScheduled(v.schedule, date);
}

export function moduleEnabledFor(t: Tracker, s: Settings): boolean {
  const m = s.modules;
  switch (t.system) {
    case 'water':
      return m.water;
    case 'meals':
      return m.meals;
    case 'workout':
      return m.workouts;
    case 'reading':
      return m.reading;
    case 'skincare-am':
    case 'skincare-pm':
      return m.skincare;
    case 'profit':
    case 'income':
    case 'expense':
      return m.finance;
    case 'investment':
      return m.investments && m.finance;
    default:
      return true;
  }
}

export const isFinanceTracker = (t: Tracker) => t.kind === 'currency' || t.system === 'profit' || t.system === 'income' || t.system === 'expense' || t.system === 'investment';

/* ------------------------------------------------------------------ tasks */

export interface Occurrence {
  task: Task;
  date: DateKey; // original date
  shownOn: DateKey;
  status: 'open' | 'done' | 'skipped';
}

export function occurrencesOn(d: Data, date: DateKey, opts: { includeSubtasks?: boolean } = {}): Occurrence[] {
  const out: Occurrence[] = [];
  for (const t of d.tasks) {
    if (t.archived || (!opts.includeSubtasks && t.parentId)) continue;
    if (!taskOccursOn(t, date)) continue;
    const ev = d.idx.taskEvents.get(t.id)?.get(date);
    if (ev?.status === 'moved') continue;
    const status = t.kind === 'once' ? (t.completedAt ? 'done' : ev?.status === 'skipped' ? 'skipped' : 'open') : ev?.status === 'done' ? 'done' : ev?.status === 'skipped' ? 'skipped' : 'open';
    out.push({ task: t, date, shownOn: date, status });
  }
  for (const ev of d.idx.movedIn.get(date) ?? []) {
    const t = d.idx.task.get(ev.taskId);
    if (!t || t.archived) continue;
    const st = t.kind === 'once' ? (t.completedAt ? 'done' : 'open') : 'open';
    // A moved recurring occurrence is completed by an event on its new date.
    const evNew = d.idx.taskEvents.get(t.id)?.get(date);
    out.push({ task: t, date: ev.date, shownOn: date, status: evNew?.status === 'done' ? 'done' : st });
  }
  return out.sort((a, b) => b.task.priority - a.task.priority || a.task.order - b.task.order);
}

export function overdueTasks(d: Data, today: DateKey): Task[] {
  return d.tasks
    .filter((t) => !t.archived && !t.parentId && t.kind === 'once' && !t.completedAt && t.dueDate && t.dueDate < today)
    .sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1));
}

export function upcomingTasks(d: Data, today: DateKey, days = 14): { task: Task; date: DateKey }[] {
  const out: { task: Task; date: DateKey }[] = [];
  const end = addDays(today, days);
  for (const t of d.tasks) {
    if (t.archived || t.parentId) continue;
    if (t.kind === 'once') {
      if (!t.completedAt && t.dueDate && t.dueDate > today && t.dueDate <= end) out.push({ task: t, date: t.dueDate });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

export const anytimeTasks = (d: Data) => d.tasks.filter((t) => !t.archived && !t.parentId && t.kind === 'once' && !t.dueDate && !t.completedAt);

/* ------------------------------------------------------------------ score */

export interface ScoreItem {
  kind: 'tracker' | 'task';
  id: string;
  name: string;
  done: boolean;
  recorded: boolean;
}

export interface DayScore {
  ratio: number | null;
  done: number;
  total: number;
  reason: 'ok' | 'no-items' | 'no-data' | 'disabled';
  items: ScoreItem[];
}

/**
 * Completion score from scheduled habits and selected tasks. Unscheduled, excused and planned rest
 * items are left out. A past day with nothing recorded is reported as "no data", never as 0%.
 */
export function dayScore(d: Data, date: DateKey): DayScore {
  if (!d.settings.modules.score) return { ratio: null, done: 0, total: 0, reason: 'disabled', items: [] };
  const items: ScoreItem[] = [];
  for (const t of d.trackers) {
    if (!t.inScore || isFinanceTracker(t)) continue;
    if (!trackerEligible(t, date, d)) continue;
    const dv = trackerDay(d, t, date);
    if (dv.status === 'excused') continue;
    const hasEntries = dv.status !== 'none';
    // A logged rest day counts as a completed workout (see trackerDay).
    items.push({ kind: 'tracker', id: t.id, name: t.name, done: dv.status === 'done', recorded: hasEntries });
  }
  for (const o of occurrencesOn(d, date)) {
    if (!o.task.inScore || o.status === 'skipped') continue;
    items.push({ kind: 'task', id: o.task.id, name: o.task.title, done: o.status === 'done', recorded: o.status === 'done' });
  }
  const total = items.length;
  const done = items.filter((i) => i.done).length;
  if (!total) return { ratio: null, done, total, reason: 'no-items', items };
  if (date < todayKey() && !items.some((i) => i.recorded) && !d.idx.journal.has(date)) return { ratio: null, done, total, reason: 'no-data', items };
  return { ratio: done / total, done, total, reason: 'ok', items };
}

/* ------------------------------------------------------------------ goals */

export function goalProgress(d: Data, g: Goal): { current: number; ratio: number } {
  let current = g.current;
  const end = g.deadline && g.deadline < todayKey() ? g.deadline : todayKey();
  switch (g.link.type) {
    case 'tracker': {
      const t = d.idx.tracker.get(g.link.trackerId);
      current = t ? g.startValue + (trackerRangeValue(d, t, g.startDate, end) ?? 0) : g.startValue;
      if (t?.aggregation === 'latest') current = trackerRangeValue(d, t, g.startDate, end) ?? g.startValue;
      break;
    }
    case 'profit':
      current = g.startValue + profitBetween(d, g.startDate, end);
      break;
    case 'book': {
      const b = d.books.find((x) => x.id === (g.link as { bookId: string }).bookId);
      current = b ? b.currentPage : 0;
      break;
    }
    case 'savings':
      current = g.startValue + txBetween(d, g.startDate, end, 'income') - txBetween(d, g.startDate, end, 'expense') - contributionsBetween(d, g.startDate, end, true);
      break;
  }
  const span = g.target - g.startValue;
  const ratio = span === 0 ? (current >= g.target ? 1 : 0) : (current - g.startValue) / span;
  return { current, ratio: Math.max(0, Math.min(1, ratio)) };
}

/* ------------------------------------------------------------------ periods */

export type PeriodId = 'today' | '7d' | '30d' | '90d' | 'year' | 'all' | 'custom';

export function periodRange(p: PeriodId, today: DateKey, custom: { from: DateKey; to: DateKey }, earliest: DateKey): { from: DateKey; to: DateKey } {
  switch (p) {
    case 'today':
      return { from: today, to: today };
    case '7d':
      return { from: addDays(today, -6), to: today };
    case '30d':
      return { from: addDays(today, -29), to: today };
    case '90d':
      return { from: addDays(today, -89), to: today };
    case 'year':
      return { from: today.slice(0, 4) + '-01-01', to: today };
    case 'all':
      return { from: earliest < today ? earliest : today, to: today };
    case 'custom':
      return custom.from <= custom.to ? custom : { from: custom.to, to: custom.from };
  }
}

/** The immediately preceding period of equal length. */
export function previousRange(r: { from: DateKey; to: DateKey }) {
  const len = diffDays(r.from, r.to) + 1;
  return { from: addDays(r.from, -len), to: addDays(r.from, -1) };
}

export function earliestDate(d: Data): DateKey {
  let e = todayKey();
  const check = (k: DateKey) => {
    if (k && k < e) e = k;
  };
  d.entries.forEach((x) => check(x.date));
  d.profit.forEach((x) => check(x.date));
  d.transactions.forEach((x) => check(x.date));
  d.investmentEvents.forEach((x) => check(x.date));
  d.workouts.forEach((x) => check(x.date));
  d.journal.forEach((x) => check(x.date));
  d.taskEvents.forEach((x) => check(x.date));
  return e;
}

export const monthRange = (k: DateKey) => ({ from: startOfMonth(k), to: endOfMonth(k) });

/** True when any record of any kind exists for the date. */
export function hasAnyRecord(d: Data, date: DateKey): boolean {
  if (d.idx.profit.has(date) || d.idx.tx.has(date) || d.idx.workouts.has(date) || d.idx.invEvents.has(date) || d.idx.journal.has(date)) return true;
  for (const m of d.idx.entries.values()) if (m.has(date)) return true;
  return false;
}

export const trackerUnit = (t: Tracker, date?: DateKey) => (date ? versionOn(t, date) : currentVersion(t)).unit;
