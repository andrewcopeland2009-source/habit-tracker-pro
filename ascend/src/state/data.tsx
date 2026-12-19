import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { db } from '../db/db';
import { DEFAULT_SETTINGS } from '../db/defaults';
import type { Settings } from '../db/types';
import { buildIndexes, type Data } from '../lib/metrics';
import { setCurrency } from '../lib/money';
import { setWaterUnit } from '../lib/units';

const Ctx = createContext<Data | null>(null);

/** Merges stored settings over defaults so new settings fields appear after an update. */
export function normalizeSettings(v: unknown): Settings {
  const s = (v && typeof v === 'object' ? v : {}) as Partial<Settings>;
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    modules: { ...DEFAULT_SETTINGS.modules, ...(s.modules ?? {}) },
    readingGoal: { ...DEFAULT_SETTINGS.readingGoal, ...(s.readingGoal ?? {}) },
    recent: { ...DEFAULT_SETTINGS.recent, ...(s.recent ?? {}) },
    plannedFunding: { ...DEFAULT_SETTINGS.plannedFunding, ...(s.plannedFunding ?? {}) },
  };
}

export function DataProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const raw = useLiveQuery(async () => {
    const [categories, trackers, entries, tasks, taskEvents, goals, profit, transactions, recurring, investments, investmentEvents, books, workouts, journal, settingsRow] =
      await Promise.all([
        db.categories.orderBy('order').toArray(),
        db.trackers.orderBy('order').toArray(),
        db.entries.toArray(),
        db.tasks.toArray(),
        db.taskEvents.toArray(),
        db.goals.toArray(),
        db.profit.toArray(),
        db.transactions.toArray(),
        db.recurring.toArray(),
        db.investments.toArray(),
        db.investmentEvents.toArray(),
        db.books.toArray(),
        db.workouts.toArray(),
        db.journal.toArray(),
        db.settings.get('app'),
      ]);
    return { categories, trackers, entries, tasks, taskEvents, goals, profit, transactions, recurring, investments, investmentEvents, books, workouts, journal, settings: normalizeSettings(settingsRow?.value) };
  });

  const data = useMemo<Data | null>(() => {
    if (!raw) return null;
    setCurrency(raw.settings.currency);
    setWaterUnit(raw.settings.waterUnit);
    return { ...raw, idx: buildIndexes(raw) };
  }, [raw]);

  if (!data) return <>{fallback}</>;
  return <Ctx.Provider value={data}>{children}</Ctx.Provider>;
}

export function useData(): Data {
  const d = useContext(Ctx);
  if (!d) throw new Error('useData outside DataProvider');
  return d;
}

export async function updateSettings(patch: Partial<Settings> | ((s: Settings) => Partial<Settings>)) {
  await db.transaction('rw', db.settings, async () => {
    const cur = normalizeSettings((await db.settings.get('app'))?.value);
    const p = typeof patch === 'function' ? patch(cur) : patch;
    await db.settings.put({ key: 'app', value: { ...cur, ...p } });
  });
}

/** Moves a value to the front of a "recently used" list. */
export function bumpRecent<K extends keyof Settings['recent']>(key: K, value: Settings['recent'][K][number]) {
  return updateSettings((s) => {
    const list = (s.recent[key] as unknown[]).filter((x) => x !== value);
    return { recent: { ...s.recent, [key]: [value, ...list].slice(0, 8) } };
  });
}
