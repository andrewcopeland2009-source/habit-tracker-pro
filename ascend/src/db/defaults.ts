import { todayKey } from '../lib/date';
import { nowIso } from '../lib/id';
import { db } from './db';
import type { Category, Settings, Tracker, TrackerVersion } from './types';

export const ACCENTS: Record<string, string> = {
  Emerald: '52 211 153',
  Mint: '110 231 183',
  Sky: '96 165 250',
  Violet: '167 139 250',
  Amber: '251 191 36',
  White: '245 245 247',
};

export const DEFAULT_SETTINGS: Settings = {
  name: 'Andrew',
  currency: 'USD',
  waterUnit: 'oz',
  weightUnit: 'lb',
  weekStart: 1,
  accent: 'Emerald',
  profitTarget: 100000,
  profitTargetBasis: 'all',
  profitTarget2: 200000,
  profitTarget2Basis: 'post',
  profitMode: 'manual',
  profitSources: ['Online business'],
  plannedFunding: { amount: 20000, everyDays: 14, anchor: todayKey() },
  expenseCategories: [
    ['food', 'Food'], ['groceries', 'Groceries'], ['transportation', 'Transportation'], ['clothing', 'Clothing'],
    ['entertainment', 'Entertainment'], ['subscriptions', 'Subscriptions'], ['business', 'Business'],
    ['advertising', 'Advertising'], ['personal-care', 'Personal care'], ['bills', 'Bills'],
    ['debt', 'Debt repayment'], ['other', 'Other'],
  ].map(([id, name]) => ({ id, name, budget: null })),
  incomeCategories: [
    ['paycheck', 'Paycheck'], ['business', 'Business income'], ['freelance', 'Freelancing'],
    ['side', 'Side hustle'], ['other', 'Other'],
  ].map(([id, name]) => ({ id, name })),
  paymentMethods: ['Debit card', 'Credit card', 'Cash', 'Bank transfer'],
  investmentCategories: [
    ['business', 'Business'], ['advertising', 'Advertising'], ['equipment', 'Equipment'], ['education', 'Education'],
    ['stocks', 'Stocks'], ['etfs', 'ETFs'], ['other', 'Other'],
  ].map(([id, name]) => ({ id, name })),
  readingGoal: { pagesPerDay: 20, minutesPerDay: null, booksPerYear: 12 },
  modules: { finance: true, investments: true, water: true, meals: true, workouts: true, reading: true, skincare: true, journal: true, score: true },
  dashboard: ['score', 'finance', 'routine', 'water', 'meals', 'workout', 'reading', 'skincare', 'tasks', 'goals', 'journal'].map((id) => ({ id, hidden: false })),
  collapsed: [],
  chartStyle: 'bar',
  showCumulative: true,
  recent: { expenseCategories: [], water: [], trackers: [], profitSources: [], parties: [] },
  onboarded: false,
};

/** Built-in categories. Users can rename, reorder, archive or delete any of them. */
const CATS: [string, string, string, string, string | null][] = [
  ['cat-health', 'General Health', 'heart-pulse', '#34d399', null],
  ['cat-fitness', 'Fitness', 'dumbbell', '#60a5fa', null],
  ['cat-fitness-recovery', 'Recovery', 'bed', '#60a5fa', 'cat-fitness'],
  ['cat-business', 'Business', 'briefcase', '#f59e0b', null],
  ['cat-business-ads', 'Advertising', 'megaphone', '#f59e0b', 'cat-business'],
  ['cat-finance', 'Personal Finance', 'wallet', '#a3e635', null],
  ['cat-finance-savings', 'Savings', 'piggy-bank', '#a3e635', 'cat-finance'],
  ['cat-invest', 'Investments', 'trending-up', '#2dd4bf', null],
  ['cat-care', 'Personal Care', 'sparkles', '#f0abfc', null],
  ['cat-education', 'Education', 'book-open', '#a78bfa', null],
  ['cat-discipline', 'Discipline', 'target', '#f87171', null],
  ['cat-life', 'Personal Life', 'home', '#fbbf24', null],
];

const v = (unit: string, target: number | null = null, schedule: TrackerVersion['schedule'] = { type: 'daily' }, targetPeriod: 'day' | 'week' = 'day'): TrackerVersion[] => [
  { from: '2000-01-01', unit, target, targetPeriod, schedule },
];

type Seed = Omit<Tracker, 'order' | 'hidden' | 'archived' | 'createdAt' | 'reminder'> & { reminder?: Tracker['reminder'] };

const TRACKERS: Seed[] = [
  { id: 'trk-water', name: 'Water', categoryId: 'cat-health', icon: 'droplet', color: '#60a5fa', kind: 'quantity', aggregation: 'sum', versions: v('ml', 2000), inScore: true, system: 'water', quickValues: [] },
  {
    id: 'trk-meals', name: 'Meals', categoryId: 'cat-health', icon: 'utensils', color: '#fbbf24', kind: 'checklist', aggregation: 'count', versions: v('meals'), inScore: true, system: 'meals',
    steps: [
      { id: 'breakfast', name: 'Breakfast', detail: '08:00' },
      { id: 'lunch', name: 'Lunch', detail: '12:30' },
      { id: 'dinner', name: 'Dinner', detail: '18:30' },
      { id: 'snacks', name: 'Snacks', detail: '' },
    ],
  },
  { id: 'trk-sleep', name: 'Sleep', categoryId: 'cat-health', icon: 'moon', color: '#818cf8', kind: 'duration', aggregation: 'latest', versions: v('min', null), inScore: false, quickValues: [360, 420, 480] },
  { id: 'trk-workout', name: 'Workout', categoryId: 'cat-fitness', icon: 'dumbbell', color: '#60a5fa', kind: 'check', aggregation: 'count', versions: v('session', null, { type: 'weekdays', days: [1, 2, 4, 5] }), inScore: true, system: 'workout' },
  { id: 'trk-stretch', name: 'Stretching', categoryId: 'cat-fitness-recovery', icon: 'activity', color: '#38bdf8', kind: 'duration', aggregation: 'sum', versions: v('min', null, { type: 'none' }), inScore: false, quickValues: [5, 10, 15] },
  { id: 'trk-profit', name: 'Profit', categoryId: 'cat-business', icon: 'line-chart', color: '#34d399', kind: 'currency', aggregation: 'sum', versions: v('USD', null, { type: 'none' }), inScore: false, system: 'profit' },
  { id: 'trk-income', name: 'Income', categoryId: 'cat-finance', icon: 'arrow-down-left', color: '#34d399', kind: 'currency', aggregation: 'sum', versions: v('USD', null, { type: 'none' }), inScore: false, system: 'income' },
  { id: 'trk-expense', name: 'Expenses', categoryId: 'cat-finance', icon: 'arrow-up-right', color: '#f87171', kind: 'currency', aggregation: 'sum', versions: v('USD', null, { type: 'none' }), inScore: false, system: 'expense' },
  { id: 'trk-invest', name: 'Investments', categoryId: 'cat-invest', icon: 'trending-up', color: '#2dd4bf', kind: 'currency', aggregation: 'sum', versions: v('USD', null, { type: 'none' }), inScore: false, system: 'investment' },
  {
    id: 'trk-skin-am', name: 'Morning skincare', categoryId: 'cat-care', icon: 'sun', color: '#f0abfc', kind: 'checklist', aggregation: 'count', versions: v('steps'), inScore: true, system: 'skincare-am',
    steps: [{ id: 'am-cleanser', name: 'Cleanser' }, { id: 'am-moist', name: 'Moisturizer' }, { id: 'am-spf', name: 'Sunscreen' }],
  },
  {
    id: 'trk-skin-pm', name: 'Evening skincare', categoryId: 'cat-care', icon: 'moon-star', color: '#c084fc', kind: 'checklist', aggregation: 'count', versions: v('steps'), inScore: true, system: 'skincare-pm',
    steps: [{ id: 'pm-cleanser', name: 'Cleanser' }, { id: 'pm-moist', name: 'Moisturizer' }],
  },
  { id: 'trk-brush', name: 'Brush teeth', categoryId: 'cat-care', icon: 'smile', color: '#e879f9', kind: 'count', aggregation: 'sum', versions: v('times', 2), inScore: true, quickValues: [1] },
  { id: 'trk-floss', name: 'Floss', categoryId: 'cat-care', icon: 'check', color: '#e879f9', kind: 'check', aggregation: 'count', versions: v(''), inScore: true },
  { id: 'trk-reading', name: 'Reading', categoryId: 'cat-education', icon: 'book-open', color: '#a78bfa', kind: 'quantity', aggregation: 'sum', versions: v('pages', 20), inScore: true, system: 'reading', quickValues: [10, 20, 30] },
  { id: 'trk-study', name: 'Studying', categoryId: 'cat-education', icon: 'graduation-cap', color: '#c4b5fd', kind: 'duration', aggregation: 'sum', versions: v('min', null, { type: 'none' }), inScore: false, quickValues: [15, 30, 60] },
  { id: 'trk-deepwork', name: 'Business work', categoryId: 'cat-discipline', icon: 'timer', color: '#f87171', kind: 'duration', aggregation: 'sum', versions: v('min', null, { type: 'none' }), inScore: false, quickValues: [30, 60, 120] },
  { id: 'trk-clean', name: 'Cleaning', categoryId: 'cat-life', icon: 'brush', color: '#fbbf24', kind: 'check', aggregation: 'count', versions: v('', null, { type: 'weekdays', days: [6] }), inScore: true },
];

export async function seedIfEmpty() {
  await db.transaction('rw', db.categories, db.trackers, db.settings, async () => {
    if ((await db.categories.count()) > 0 || (await db.settings.get('app'))) return;
    const now = nowIso();
    const cats: Category[] = CATS.map(([id, name, icon, color, parentId], i) => ({ id, name, icon, color, parentId, order: i, archived: false, createdAt: now }));
    const trackers: Tracker[] = TRACKERS.map((t, i) => ({ ...t, reminder: t.reminder ?? null, order: i, hidden: false, archived: false, createdAt: '2000-01-01T00:00:00.000Z' }));
    // Default trackers count from the day they're created, not retroactively.
    const today = todayKey();
    for (const t of trackers) {
      t.createdAt = now;
      t.versions = t.versions.map((x) => ({ ...x, from: today }));
    }
    await db.categories.bulkAdd(cats);
    await db.trackers.bulkAdd(trackers);
    await db.settings.put({ key: 'app', value: DEFAULT_SETTINGS });
  });
}
