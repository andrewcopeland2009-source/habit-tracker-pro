/** Local calendar date, YYYY-MM-DD. Timestamps are stored separately as ISO strings. */
export type DateKey = string;
/** Money is always integer cents. */
export type Cents = number;

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  parentId: string | null;
  order: number;
  archived: boolean;
  createdAt: string;
}

export type TrackerKind = 'check' | 'count' | 'quantity' | 'duration' | 'currency' | 'rating' | 'checklist';
export type Aggregation = 'sum' | 'latest' | 'average' | 'count';

/** Built-in modules are trackers too, so they live in categories, scores and analytics like any other. */
export type SystemModule =
  | 'water'
  | 'meals'
  | 'workout'
  | 'reading'
  | 'skincare-am'
  | 'skincare-pm'
  | 'profit'
  | 'income'
  | 'expense'
  | 'investment';

export type Schedule =
  | { type: 'daily' }
  | { type: 'weekdays'; days: number[] } // 0 = Sunday
  | { type: 'interval'; every: number; anchor: DateKey }
  | { type: 'none' }; // logged freely, never scheduled

export interface ChecklistStep {
  id: string;
  name: string;
  detail?: string; // product for skincare, time for meals
  archived?: boolean;
}

/**
 * Definition values that can change over time. Each version applies from its date onward,
 * so past days are always judged by the target and unit that were in force then.
 */
export interface TrackerVersion {
  from: DateKey;
  target: number | null;
  targetPeriod: 'day' | 'week';
  unit: string;
  schedule: Schedule;
}

export interface Tracker {
  id: string;
  name: string;
  categoryId: string;
  icon: string;
  color: string;
  kind: TrackerKind;
  aggregation: Aggregation;
  versions: TrackerVersion[];
  steps?: ChecklistStep[];
  reminder: { enabled: boolean; time: string } | null;
  inScore: boolean;
  quickValues?: number[];
  order: number;
  hidden: boolean;
  archived: boolean;
  system?: SystemModule;
  createdAt: string;
}

export interface Entry {
  id: string;
  trackerId: string;
  date: DateKey;
  ts: string;
  value: number;
  /** done: counts. excused: removed from the score that day. */
  status: 'done' | 'excused';
  stepId?: string;
  note?: string;
  bookId?: string;
  minutes?: number;
  photoId?: string;
  createdAt: string;
}

export type Recurrence =
  | { type: 'daily' }
  | { type: 'weekdays'; days: number[] }
  | { type: 'weekly'; day: number }
  | { type: 'interval'; every: number; unit: 'day' | 'week' | 'month' };

export interface Task {
  id: string;
  title: string;
  categoryId: string;
  parentId: string | null;
  notes: string;
  priority: 0 | 1 | 2 | 3;
  kind: 'once' | 'recurring';
  dueDate: DateKey | null;
  /** Recurrence rules over time; the latest with from <= date applies. */
  rules: { from: DateKey; rule: Recurrence; until?: DateKey | null }[];
  inScore: boolean;
  order: number;
  archived: boolean;
  completedAt: string | null;
  createdAt: string;
}

/** A recorded occurrence of a task on a date: completed, skipped, or moved to another date. */
export interface TaskEvent {
  id: string;
  taskId: string;
  date: DateKey; // the occurrence's original date
  status: 'done' | 'skipped' | 'moved';
  movedTo?: DateKey;
  ts: string;
}

export interface Milestone {
  id: string;
  label: string;
  value: number;
}

export type GoalLink =
  | { type: 'manual' }
  | { type: 'tracker'; trackerId: string }
  | { type: 'profit' }
  | { type: 'book'; bookId: string }
  | { type: 'savings' };

export interface Goal {
  id: string;
  title: string;
  categoryId: string;
  unit: string;
  isMoney: boolean;
  startValue: number;
  target: number;
  current: number; // manual progress; ignored for linked goals
  startDate: DateKey;
  deadline: DateKey | null;
  milestones: Milestone[];
  link: GoalLink;
  archived: boolean;
  completedAt: string | null;
  createdAt: string;
}

export interface ProfitEntry {
  id: string;
  amount: Cents; // negative for a loss
  source: string;
  date: DateKey;
  time: string;
  taxBasis: 'pre' | 'post';
  notes: string;
  createdAt: string;
}

export interface Transaction {
  id: string;
  type: 'income' | 'expense';
  amount: Cents; // always positive
  date: DateKey;
  time: string;
  category: string; // expense category id or income category id
  party: string; // merchant (expense) or source (income)
  description: string;
  paymentMethod: string;
  scope: 'personal' | 'business';
  receiptId?: string;
  recurringId?: string;
  createdAt: string;
}

export interface RecurringTemplate {
  id: string;
  type: 'income' | 'expense';
  amount: Cents;
  party: string;
  category: string;
  paymentMethod: string;
  scope: 'personal' | 'business';
  cadence: 'weekly' | 'biweekly' | 'monthly' | 'yearly';
  anchor: DateKey;
  active: boolean;
  createdAt: string;
}

export interface Investment {
  id: string;
  name: string;
  category: string; // business, advertising, equipment, education, stocks, etfs, other
  notes: string;
  closed: boolean;
  createdAt: string;
}

export interface InvestmentEvent {
  id: string;
  investmentId: string;
  type: 'contribution' | 'withdrawal' | 'return' | 'valuation';
  amount: Cents;
  date: DateKey;
  /** The same cash outflow already logged as an expense. Counted once in cash flow. */
  linkedTxId?: string;
  notes: string;
  createdAt: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  coverId?: string;
  totalPages: number;
  currentPage: number;
  startDate: DateKey | null;
  finishDate: DateKey | null;
  status: 'reading' | 'finished' | 'queued' | 'paused';
  notes: string;
  createdAt: string;
}

export interface WorkoutSet {
  reps?: number;
  weight?: number; // in the workout's unit
  seconds?: number;
  distance?: number;
}

export interface Exercise {
  id: string;
  name: string;
  sets: WorkoutSet[];
}

export interface Workout {
  id: string;
  date: DateKey;
  time: string;
  type: 'strength' | 'calisthenics' | 'cardio' | 'sports' | 'mobility' | 'rest';
  title: string;
  minutes: number;
  weightUnit: 'lb' | 'kg';
  exercises: Exercise[];
  notes: string;
  createdAt: string;
}

export interface Journal {
  date: DateKey;
  wentWell: string;
  learned: string;
  improve: string;
  updatedAt: string;
}

export interface Attachment {
  id: string;
  blob: Blob;
  type: string;
  createdAt: string;
}

export interface Setting {
  key: string;
  value: unknown;
}

export interface NamedItem {
  id: string;
  name: string;
  archived?: boolean;
}

export type DashCardId = string; // 'score' | 'finance' | ... | `tracker:${id}`

export interface Settings {
  name: string;
  currency: string;
  waterUnit: 'ml' | 'oz';
  weightUnit: 'lb' | 'kg';
  weekStart: 0 | 1;
  accent: string;
  profitTarget: Cents;
  profitTargetBasis: 'all' | 'pre' | 'post';
  profitTarget2: Cents;
  profitTarget2Basis: 'all' | 'pre' | 'post';
  profitMode: 'manual' | 'calculated';
  profitSources: string[];
  plannedFunding: { amount: Cents; everyDays: number; anchor: DateKey };
  expenseCategories: (NamedItem & { budget: Cents | null })[];
  incomeCategories: NamedItem[];
  paymentMethods: string[];
  investmentCategories: NamedItem[];
  readingGoal: { pagesPerDay: number | null; minutesPerDay: number | null; booksPerYear: number | null };
  modules: Record<'finance' | 'investments' | 'water' | 'meals' | 'workouts' | 'reading' | 'skincare' | 'journal' | 'score', boolean>;
  dashboard: { id: DashCardId; hidden: boolean }[];
  collapsed: string[];
  chartStyle: 'bar' | 'line';
  showCumulative: boolean;
  recent: { expenseCategories: string[]; water: number[]; trackers: string[]; profitSources: string[]; parties: string[] };
  onboarded: boolean;
}
